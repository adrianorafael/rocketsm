#!/usr/bin/env bash
# Prova de que os testes de ataque pegam o furo que a migração corrige.
#
# Roda qa/banco/rodar.sh com as migrações ATÉ a anterior à correção e exige
# que falhem exatamente as verificações do ataque, nem mais nem menos. Se
# passarem lá, o teste não prova nada; se falhar outra, o ensaio quebrou por
# outro motivo.
#
# Uso: qa/banco/provar-regressao.sh
# Prova 1, risco residual 1 da spec 0003: sem
# 20261205140000_protege_conclusao_de_senha_e_eventos_de_acesso.sql, quem chama
# a RPC direto zera a marca de troca de senha sem trocar a senha, conclui o
# bootstrap e forja eventos de login.
# Prova 2, spec 0004: com as migrações todas, mas sem os gatilhos que
# conferem a transição (removidos numa cópia da migração 20261205150000),
# falham exatamente as verificações REG que dependem do banco recusar a
# transição; com eles, passam.
#
# Prova 3, RN-021: sem a migração 20261206100000, falham exatamente as
# verificações REG que dependem do banco recusar o segundo problema.
#
# Prova 4, spec 0005 (REV-031): com a reserva de envios aceitando também
# bloqueada_nota_privada (cópia sabotada da migração 20261206120000), falham
# exatamente as verificações DSP que provam que a linha bloqueada nunca é
# reservada nem tentada; com o filtro, passam.
#
# Prova 5, spec 0006: com a autenticação da API sabotada para aceitar
# qualquer tipo de origem (cópia da migração 20261206140000 sem o filtro de
# tipo e modo), falha exatamente INT02, o token de webhook usado como chave
# da API; com o filtro, passa.
# Prova 6, spec 0006: sem a migração 20261206150000, a autenticação genérica
# antiga continua no banco e falha exatamente INT45.
#
# Prova 7, spec 0007 (CT-C32): sem a migração 20261207100100, o carrinho
# aceita pela Data API mais de 20 linhas ou 50 itens e falham exatamente as
# verificações CAT06; a submissão continua recusando pelo próprio limite.
#
# Prova 8, spec 0007 (CT-C33, REV-002): com a exclusão do solicitante
# sabotada em privado.criar_aprovacoes_nivel (cópia da migração
# 20261207100000), a APR vai à própria solicitante e falham exatamente as
# verificações de autoaprovação: CAT08 e as da bateria e dos ataques que já
# provavam a REV-002 (v002d, R002b, R002g), agora pela mesma função.
#
# Prova 9, spec 0008 (CT-L17): com o filtro do titular sabotado em
# exportar_meus_dados (cópia da migração 20261208100300), a exportação leva
# registros e notas de terceiros e falham exatamente LGP12a e LGP12b.
#
# Prova 10, spec 0008 (CT-L18, ADR 0033 proposta): sem a migração 20261208100100, a
# trilha volta a gravar nome, e-mail e conteúdo de perfil e registro
# anonimizados e falham exatamente LGP05h, LGP09l, LGP09m e LGP11a.
#
# Prova 11, spec 0009 (CT-P21): com a conferência do conjunto aprovado
# sabotada em 20261209100100, a CHG normal vai de aguardando_aprovacao a
# agendada sem aprovação e falham exatamente MUD13a e MUD13b.
#
# Prova 12, spec 0010 (CT-K21): com o filtro de visibilidade e de portal
# tirado da política artigos_select (cópia da migração 20261210100100),
# todo artigo publicado vale para qualquer pessoa logada e falham
# exatamente KB07a (o interno vaza para a solicitante), KB07d (o artigo
# do portal restrito vaza para quem está fora do público dele) e as
# verificações antigas do mesmo furo (REV-005: R005b, S005a, S005b, w005a e
# w005d).
#
# Prova 13, spec 0011 (CT-U16, RF-349): sem a migração 20261211100200,
# privado.usuario_ativo ignora o corte de sessões e falham exatamente as
# ADM14 (a sessão iniciada antes do corte, a sem amr nem session_id e a
# cuja linha do Auth sumiu continuam lendo); desde a revisão da 0.20.3, também a
# TAD20e (a sessão anterior ao corte lê o modo de cadastro) e, desde a spec
# 0029, a ACO01a (a sessão anterior ao corte lista a base).
#
# Prova 14, spec 0012 (CT-V08, PEND-064): sem a migração 20261212100300, a
# anonimização deixa o convite com o nome e o e-mail da pessoa, os ids de
# estrutura, a troca de e-mail pendente e a gestão do departamento, e
# falham exatamente as CNT14.
#
# Prova 15, spec 0013 (CT-W07): sem a migração 20261213100200, o valor do
# parâmetro não tem guarda: a RPC e o dono do banco gravam prazo fora da
# RN-170, tipo de conteúdo ativo, texto no lugar do número e chave sem
# regra, e falham exatamente as CFG03.
#
# Prova 16, spec 0013 (desvio 4 resolvido): sem a migração 20261213100400,
# o checklist de go-live volta a confiar em p_permite_demo de quem chama:
# o administrador pela Data API diz false, aprova a demonstração que a
# instalação permite e conclui o go-live. Falham exatamente CFG12a, CFG12b
# e CFG12e.
#
# Prova 17, spec 0014 (CT-X08): sem a migração 20261214100300, o destino do
# webhook de saída não tem guarda: a RPC e o dono do banco gravam IP
# literal privado, localhost, porta fora da 443, credencial na URL e o
# endereço de metadados, e falham exatamente as SAI05 (menos a SAI05i, o
# destino público que continua aceito).
# Prova 18, spec 0016 (CT-Y07): sem a migração 20261216100300, a fila do
# canal do Teams não tem guarda: o dono do banco grava linha com a URL no
# destino, para grupo sem canal ou inativo, do lote de demonstração e de
# nota privada, e falham exatamente as CAN08.
# Prova 19, spec 0017 (CT-Z07): sem as migrações 20261217100200 e
# 20261217100800 (o gatilho e a sua revisão), a fila não tem o limite de
# 20 e-mails por hora (RN-463): a 21ª linha da hora, em maiúsculas, pelo
# despacho, pelo aviso da administração e a que nasce falhou sai pendente,
# a corrida passa de 20 e nada é retido por trava ocupada nem fora de READ
# COMMITTED. Falham exatamente as LIM04, LIM14a, LIM14b e LIM14d. O que a
# guarda não cobre: o dono que grava criado_em retroativo (R0017-07).
# Prova 20, spec 0017 (CT-Z08): sem a migração 20261217100300, o dono do
# banco grava condição de regra com chave desconhecida, lista vazia, valor
# fora do domínio, id em texto e lista no lugar do objeto, e falham
# exatamente as LIM08.
# Provas 21 a 30, correções da revisão da spec 0017
# (docs/09-seguranca/revisao-spec-0017.md), pela função provar_sem:
# - 21 (R0017-01): sem 20261217100400, a RPC aceita o sexto teste da hora
#   e falham exatamente as LIM12;
# - 22 (R0017-02): sem 20261217100900 e sem 20261217101200 (que recria a
#   mesma função), o reenvio volta a pendente a linha de quem não pode mais
#   receber e fura o limite, e falham as LIM13 (a LIM13e inclusive);
# - 23 (R0017-03): com a trava que espera no lugar de 20261217100600, as
#   duas conexões em ordem inversa terminam em deadlock e falha só a LIM14b;
# - 24 (R0017-06): sem trava nenhuma em 20261217100600, a corrida passa
#   de 20 e nada é retido por trava ocupada: falham LIM14a e LIM14b;
# - 25 (R0017-04): sem 20261217100500 e sem 20261217101300 (que recria
#   definir_papeis_usuario), o aviso de segurança da conta e a aprovação
#   repassada saem como conta.aviso e contam: falham as LIM15 e as LIM17
#   (nenhum e-mail sai como conta.seguranca); a 20261231100350 recria a
#   repassar_aprovacoes (PEND-555) e sai junto, e falham ARA11a e ARA11d;
# - 26 (R0017-08): sem 20261217101100, o número não canônico não casa e
#   falha só a LIM16a;
# - 27 (R0017-05, R0017-13): sem 20261217101000, a retida gravada depois do
#   resumo da hora não vai a um resumo complementar e a retida por trava
#   ocupada não é decidida de novo pelo tique: falham LIM05h e LIM14c;
# - 28 (R0017-06, R0017-13): com a trava de 20261217100600 sem a conferência
#   do isolamento, a linha em REPEATABLE READ conta com um instantâneo
#   anterior à trava e sai pendente: falha só a LIM14d;
# - 29 (R0017-11): sem 20261217101200, o reenvio decide o interno só pelo
#   evento da linha e reenvia o corpo com o evento interno agrupado: falha
#   só a LIM13e;
# - 30 (R0017-12): sem 20261217101300, cada troca de papel manda um e-mail
#   de conta.seguranca a cada administrador, sem janela: falham as LIM17.
# Provas 31 a 33, correções da revisão da spec 0019
# (docs/11-design/revisao-telas-0019.md):
# - 31 (PEND-214 proposta): com as guardas da troca pendente e da origem
#   tiradas da cópia vigente de ler_meu_convite e de
#   registrar_aceite_da_politica (20261218100200 e, desde a 0.18.2, também
#   a cópia vigente do aceite em 20261218100600), a conta que já aceitou e
#   a de origem manual leem o convite e gravam o aceite: falham exatamente
#   CNV02a, CNV02b, CNV05a, CNV05b e CNV05e;
# - 32 (achado 1): sem 20261218100100 e sem 20261218100500 (que recria a
#   mesma função), a senha da conta de convite conclui sem o aceite, sem o
#   link recente e pela troca do primeiro acesso, e o administrador de
#   origem manual conclui com o motivo do convite: falham CNV07a a CNV07e,
#   CNV07g e CNV08a (desde a spec 0022, sem 20261223100000 também, e
#   também a CNV10a);
# - 33 (achado 2): com a reserva de 20261218100300 sem a trava da chave,
#   a segunda conexão conta sem ver a primeira e não espera: falham
#   exatamente ENT02a e ENT02b.
# Provas 34 a 38, correções da reconferência da spec 0019 (seção 5):
# - 34 (PEND-224): sem 20261218100500, o administrador de origem convite
#   conclui o bootstrap da instalação: falha só a CNV08a (desde a spec
#   0022, sem 20261223100000 também, e também a CNV10a);
# - 35 (PEND-225): sem 20261218100600, a sessão do convite de 30 dias (e a
#   sem link) grava o aceite da política: falham CNV09a a CNV09c;
# - 36 (PEND-218): sem 20261218100700, o login comum de quem já tinha fator,
#   outra sessão com o mesmo fator e o fator não verificado gravam
#   "segundo fator cadastrado": falham ENT03e a ENT03g;
# - 37 (PEND-226): com a conferência da chave cheia tirada de
#   20261218100800, quem tem 49 tentativas grava o bloqueio e o aviso:
#   falha só a ENT04a;
# - 38 (PEND-226): com a guarda do administrador em aal2 tirada de
#   20261218100800, quem não é administrador e o administrador em aal1
#   apagam as tentativas de outra pessoa: falham ENT05a a ENT05c.
# Provas 39 a 42, spec 0020 (provisionamento do primeiro administrador),
# cada uma tira uma guarda de privado.provisionar_primeiro_administrador
# (20261219100000):
# - 39: sem a conferência da conta criada pelo seed, a conta comum e a
#   conta com senha viram administradoras: falham PRV02a e PRV02b;
# - 40: sem a recusa com outro administrador ativo, uma segunda conta do
#   seed vira administradora: falha só a PRV04a;
# - 41: sem a recusa do bootstrap concluído, a instalação que perdeu todos
#   os administradores ganha outro pelo seed: falha só a PRV08a;
# - 42: sem a recusa do perfil existente, a conta com perfil de convite e o
#   metadado do seed chega ao insert: falha só a PRV02d.
# Prova 43 (PEND-150): sem a recusa com outro administrador ativo em
# privado.desbloquear_segundo_fator_pelo_operador (20261219100100), o
# operador desbloqueia quem o RB-15 cobre: falha só a PRV09b.
# Desde a 0.19.1, as Provas 39 a 42 tiram a guarda também da cópia vigente
# de 20261219100300, e a 43 também da de 20261219100400 (as conferências
# novas da conta do seed fazem a 39 exigir também PRV02h a PRV02k).
# Provas 44 a 47, correções da revisão da spec 0020
# (docs/09-seguranca/revisao-spec-0020.md):
# - 44 (R0020-01): sem 20261219100200, a conta do seed volta a ser
#   reconhecida pelo metadado de usuário e pela senha vazia, e a conta
#   forjada pelo cadastro aberto, a sem convite, a que já entrou e a sem a
#   marca do servidor viram administradoras: falham PRV01e e PRV02h a
#   PRV02k;
# - 45 (R0020-06): sem 20261219100300, a função cria o administrador em
#   REPEATABLE READ e SERIALIZABLE: falham PRV10a e PRV10b;
# - 46 (R0020-12): sem a recusa de quem não é administrador ativo nas duas
#   cópias do desbloqueio pelo operador, sem nenhum outro administrador, o
#   operador desbloqueia qualquer pessoa: falha só a PRV09c;
# - 47 (R0020-12): sem 20261219100400, a pessoa desbloqueada pelo operador
#   não recebe aviso: falha só a PRV09g.
# Provas 48 e 49, correções da 0.19.2 (spec 0020, seção 16):
# - 48 (PEND-251 e PEND-252): sem 20261219100500, o desbloqueio pelo
#   administrador não avisa, e o do operador avisa com a frase dos papéis e
#   suprimido pelo e-mail do bloqueio: falham ENT06a a ENT06c e PRV09h;
# - 49 (PEND-254): sem o `for update` da linha da instalação nas duas
#   cópias de privado.provisionar_primeiro_administrador, dois seeds
#   simultâneos por duas conexões viram administradores: falham PRV11a e
#   PRV11b.
# Desde a 0.19.2, a 20261219100500 copia public.desbloquear_segundo_fator_usuario
# e privado.desbloquear_segundo_fator_pelo_operador: a Prova 38 tira a
# guarda das duas cópias da primeira; as Provas 43 e 46, das três cópias da
# segunda; e a 47 remove 20261219100400 e 20261219100500 (falham também
# ENT06a a ENT06c e PRV09h). A Prova 40 também pega a corrida: sem a recusa
# com outro administrador, a segunda conexão espera a trava e cria outro
# (falham PRV04a, PRV11a e PRV11b).
# Desde a 0.20.0 (spec 0021), as migrações 20261220100200 (migração 3) e
# 20261220100400 (migração 5) recriam definir_papeis_usuario e o desbloqueio
# pelo administrador por cópia inteira: as Provas 25 e 30 removem também a
# migração 3 (falham também TAD08a a TAD08c; a 25, também a TAD14k, porque
# conta.seguranca volta a contar no limite da hora); a 38 tira a guarda
# também da cópia da migração 5; e as 47 e 48 removem também a migração 5
# (falha também a TAD09b).
# Provas 50 a 60, spec 0021 (reautenticação recente, relógio dos fatores e
# aviso de texto fixo), cada uma tira ou troca com sed uma linha de forma
# fixa das migrações 20261220100000 a 20261220100400:
# - 50: sem a chamada privado.exigir_reautenticacao nas migrações 3 a 5, as
#   ações privilegiadas gravam com o código antigo: falham TAD08a a TAD08c,
#   TAD09a a TAD09h, TAD09l, TAD09m e TAD15;
# - 51: sem a guarda do papel nas três leituras: falham TAD01a a TAD01c;
# - 52: sem a guarda de MFA nas três leituras: falham TAD02a a TAD02c;
# - 53: sem a conferência do fator estabelecido: falham TAD11a a TAD11d,
#   TAD11f, TAD11g, TAD13a a TAD13c e TAD15;
# - 54: sem a sessão viva: falham TAD12a a TAD12g, TAD12i e TAD12j;
# - 55: com o relógio trocado por um de 30 dias: falham TAD11b, TAD11f e
#   TAD13a a TAD13c;
# - 56: sem o gatilho em auth.mfa_factors: falham TAD14a a TAD14c e TAD14f
#   (desde a 0.20.1, também TAD18a e TAD18c, que exigem a marca do gatilho);
# - 57: sem o amr do JWT: falham TAD10a e TAD10c;
# - 58: sem o gatilho em auth.users: falham TAD16a e TAD16c a TAD16e (desde
#   a 0.20.1, também TAD18b);
# - 59: com a trava que espera nos dois gatilhos: falham TAD14l e TAD16e;
# - 60: com a janela lida de fila_envios.criado_em: falha só a TAD14n.
# Desde a 0.20.1 (revisão docs/09-seguranca/revisao-0.20.0-banco.md), a
# 20261221100000 recria as duas funções de gatilho (com o lock_timeout) e a
# 20261221100100, privado.avisar_seguranca_em_texto_fixo (com o id_evento
# pela época), por cópia inteira de 20261220100100:
# - 59 troca a tentativa da trava nas duas cópias; com o lock_timeout, a trava
#   que espera cai em 55P03 em 200 ms e o estado final fica igual, e TAD14l e
#   TAD16e falham pela duração (menos de 150 ms);
# - 60 troca a leitura da janela nas duas cópias;
# - 61: sem a 20261221100000, os gatilhos esperam a trava de relação até o
#   statement_timeout: falham TAD18a a TAD18c;
# - 62: sem a 20261221100100, o id_evento muda com o fuso: falha só a TAD19a;
# - 63: com a carga inicial da 20261220100100 gravando a impressão inválida,
#   mudou_em de agora e avisado_em nulo (a sabotagem I da revisão): falham
#   TAD17a e TAD17c.
# Desde a 0.20.3 (PEND-296, PEND-263, PEND-285), as RPCs avisam por
# privado.avisar_seguranca_por_tipo (20261222100000: texto fixo e janela por
# destinatário, pessoa afetada e tipo em privado.janelas_de_aviso), em cópias
# inteiras dos chamadores (20261222100100 a 20261222100400). As provas que
# removem ou trocam a cópia anterior de um chamador fazem o mesmo na cópia
# nova, e as verificações novas que dependem dela entram na lista:
# - 25 e 30 removem também 20261222100300 (falham também AVS01d e AVS04a);
# - 36 remove também 20261222100100 (falham também AVS01c e AVS02b);
# - 37 troca a chave cheia também em 20261222100200;
# - 38 e 50 trocam a guarda e a reautenticação também em 20261222100400, e
#   43 e 46, as recusas do operador, também ali;
# - 47 e 48 removem também 20261222100400 (falham também AVS01b, AVS02b,
#   AVS03a, AVS03b e PRV09i);
# - 64: sem as quatro cópias, os chamadores voltam às funções antigas, que
#   leem o modelo e contam a janela por fila_envios.criado_em: falham AVS01a
#   a AVS01d, AVS02a, AVS02b, AVS03a, AVS03b, AVS04a e PRV09i;
# - 65: com a janela do aviso por tipo lida de fila_envios.criado_em, o
#   reenvio adia o e-mail: falha só a AVS04a;
# - 66: sem a janela, toda chamada manda e-mail: falham ENT06c, LIM17a e
#   LIM17b.
# - 67 e 68 (PEND-308): public.ler_modo_de_cadastro (20261222100500) sem a
#   guarda do papel, o agente e a auditora leem (falha só a TAD20b); sem a do
#   MFA, o administrador em aal1 com MFA exigido lê (só a TAD20c).
# Spec 0020, seção 17 (PEND-289 e PEND-264):
# - 47 e 48 removem a 20261219100500, que cria a função do aviso do
#   desbloqueio: falha também a PRV12a (a função não existe);
# - 49: sem o for update, a segunda conexão não espera a trava, e a PRV11a
#   falha também por não ver a espera em pg_stat_activity;
# - 69: a 20261219100500 com grant a public no lugar do revoke da função do
#   aviso do desbloqueio: a sessão e a Data API a executariam; falham
#   PRV12a, PRV12b e PRV12c.
# Revisão da 0.20.3 (docs/09-seguranca/revisao-0.20.3.md, PEND-330 a
# PEND-332):
# - 70 (R0203-01): com a vez do aviso por tipo decidida por `not exists` e
#   gravada depois, em dois comandos (a sabotagem C da revisão), as duas
#   conexões simultâneas mandam dois e-mails: falham AVS06a e AVS06b (a
#   AVS06c, em que a primeira desfaz, e a AVS06d, de tipos diferentes,
#   continuam passando);
# - 71 (R0203-03): uma migração a mais, depois de todas, cria uma função de
#   privado que chama privado.avisar_seguranca_da_conta: falha só a AVS05c.
# As verificações novas também entram em provas antigas: a 13 (sem o corte
# de sessões) derruba a TAD20e; a 25 (sem a isenção), a AVS06d (a segunda
# conexão acha o endereço travado e a linha nasce retida); as 36, 48 e 64
# trazem de volta um chamador antigo (AVS05c); as 65 e 66 trocam a janela
# (AVS06a e AVS06b). A guarda `privado.usuario_ativo()` de
# public.ler_modo_de_cadastro (R0203-02) não tem prova própria: ela repete a
# que privado.tem_papel já aplica (por privado.papeis_atuais), e sem a linha
# a TAD20e continua passando; quem a prova é a 13 (o corte de sessões) e,
# desde a PEND-349, a 77 (a conta ativa em privado.usuario_ativo).
# Revisão da 0.20.4 (docs/09-seguranca/revisao-0.20.4.md, PEND-335,
# PEND-337 e PEND-338):
# - 72 (R0204-03): numa cópia de scripts/provisionar/conferir-instalacao.ts,
#   a linha do sujeito da leitura sob RLS com bool_and no lugar do bool_or (a
#   sabotagem C1 da revisão). O rodar.sh lê a consulta da cópia
#   (CONFERENCIA_DA_INSTALACAO, só nesta prova): falham exatamente PRV13e e
#   PRV13f, os dois casos em que a RLS vale para o papel em parte das três
#   tabelas; nos outros cinco a resposta é igual nas três e bool_and coincide
#   com bool_or;
# - 73 (R0204-05): uma migração a mais, depois de todas, concede EXECUTE de
#   privado.cortar_sessoes(uuid) a authenticated (a sabotagem E): falha só a
#   PRV12d, a lista fechada das security definer de privado executáveis
#   pela sessão. A 69, que concede a função do aviso do desbloqueio a
#   public, passa a esperar também a PRV12d.
# A PRV11a confere desde a PEND-338 que quem bloqueia a segunda conexão é a
# primeira (pg_blocking_pids e o pid guardado); as Provas 40 e 49 continuam
# com o mesmo conjunto.
# Revisão da 0.20.7 (docs/09-seguranca/revisao-0.20.7.md, PEND-349 e,
# opcional, PEND-331):
# - 74 e 75 (R0207-06, a sabotagem S7): a chamadora da Prova 71 numa
#   migração a mais com corpo begin atomic (prosrc vazio; achada pela
#   dependência em pg_depend e pelo texto de pg_get_functiondef) e com o
#   schema e o nome entre aspas ("privado"."avisar_seguranca_da_conta"(,
#   achada pelo texto): falha só a AVS05c em cada uma. Provas separadas, uma
#   forma por prova, para que cada forma derrube a AVS05c sozinha;
# - 76 (R0207-07): uma migração a mais concede EXECUTE de
#   privado.ip_reservado(inet), security invoker de fora da lista, a
#   authenticated: falha só a PRV12e, a lista fechada das 13 invoker de
#   privado executáveis pela sessão;
# - 77 (a sabotagem S6, PEND-331): privado.usuario_ativo sem `p.ativo` na
#   cópia vigente (20261211100200): a conta desativada continua ativa para
#   a RLS e as RPCs, e falham exatamente AUT12, AUT13, TAD20e e a m6 da
#   bateria (a linha `    where p.id = (select auth.uid()) and p.ativo and
#   p.anonimizado_em is null` precisa continuar com essa forma).
# Desde a PEND-349 as AVS06 conferem a espera como a PRV11a (trava de linha
# e o pid da conexão 1 em pg_blocking_pids da 2), e a AVS06d exige nenhuma
# espera de trava; as Provas 25, 65, 66 e 70 continuam com o mesmo conjunto.
# Revisão da 0.20.10 (docs/09-seguranca/revisao-0.20.10.md, PEND-352):
# - 78 (R0210-03, a sabotagem SB1): a chamadora da Prova 71 numa migração a
#   mais, em plpgsql, com um comentário entre o nome e o parêntese
#   (privado.avisar_seguranca_da_conta /* ... */ (, sem pg_depend nem o
#   texto cru que case): falha só a AVS05c, achada pelo texto sem os
#   comentários. A AVS05c olha só public, privado e o pg_temp da sessão.
# Spec 0022 (PEND-219, o IP de quem chama fora da trilha):
# - 79 (RF-J01): sem 20261223100000, a senha definida volta a gravar o
#   `p_ip` de quem chama: falha só a CNV10a;
# - 80 (RF-J02): sem 20261223100100, o login e o acesso negado voltam a
#   gravar o `p_ip`: falham exatamente CNV10b e CNV10c, e, desde a emenda
#   da revisão da 0.21.0 (RF-J16), também a CNV10e (o encerramento das
#   outras sessões).
# A 20261223100000 é a cópia vigente de public.concluir_definicao_de_senha:
# as Provas 32 e 34, que removem as cópias anteriores, removem também ela e
# esperam também a CNV10a. A AUT18 deixou de olhar o IP (a Prova 1 roda
# sem 20261205140000, com a função que grava o `p_ip`).
# Triagem das pendências do segundo fator e dos papéis (PEND-151, PEND-232 e
# PEND-283; specs 0019 e 0021, emendas):
# - 85 (PEND-151, N7 da reconferência da 0.18.2): a recusa do desbloqueio
#   da própria conta (a linha `  if p_usuario = v_uid then`) trocada por um
#   if falso nas quatro cópias de public.desbloquear_segundo_fator_usuario
#   (20261218100800, 20261219100500, 20261220100400 e 20261222100400; nunca
#   20261220100300, onde a mesma linha é de outras funções): falha só a
#   ENT05d;
# - 86 (PEND-232): a cópia vigente de registrar_teto_do_segundo_fator
#   (20261223200100) sem a chamada do aviso à administração: falham as
#   AVS07. A 20261223200000 recopia avisar_seguranca_por_tipo com o tipo
#   novo: as Provas 65, 66 e 70 trocam as linhas da janela nas duas cópias
#   (a 66 espera também AVS07a e AVS07b); a 37 troca a conferência da chave
#   cheia também na cópia nova do teto, e a 64 a remove (espera também as
#   AVS07);
# - 87 e 88 (PEND-283): public.definir_papeis_usuario_conferidos
#   (20261223200200) sem a comparação com os papéis esperados (a linha
#   `  if v_atuais is distinct from v_esperados then` vira um if falso:
#   TAD21b e TAD21d) e sem a trava da linha do perfil (a linha
#   `  perform privado.perfil_para_gravar(p_usuario);` some: a segunda
#   conexão lê os papéis antes do commit da primeira e grava por cima, só a
#   TAD21d);
# - 89 (PEND-283): a mesma função sem a guarda da administração (a linha
#   `  perform privado.entrar_na_administracao(p_id_correlacao);` some):
#   quem não administra recebe o 40001 e aprende os papéis de alguém, só a
#   TAD21c.
# Revisão da 0.21.0 (PEND-353 e PEND-356; specs 0021 e 0022, emendas):
# - 90 (RF-D12b): a cópia vigente de privado.perfil_para_gravar
#   (20261224100000) volta ao `for update`: a chave estrangeira de quem é
#   avisado (o `for key share` de outra pessoa) espera a trava da linha do
#   perfil: falham TAD22b a TAD22d (desde a PEND-358, as duas trocas da
#   TAD22a tiram administrador e passam em série pela trava dos
#   administradores, uma espera consultiva que o caso aceita);
# - 91 (RF-D12b): a cópia vigente de registrar_teto_do_segundo_fator
#   (20261224100100) volta ao `for update`: falham TAD22c a TAD22e. A 37
#   troca a conferência da chave cheia também nessa cópia, a 86 tira o
#   aviso das duas cópias do teto, e a 64 a remove (espera também TAD22c e
#   TAD22d, porque o teto deixa de rodar);
# - 92 e 93 (RF-J17, a SB1 e a SB2 da revisão da 0.21.0): a chamadora da
#   Prova 71 com um `-- /*` de linha antes do parêntese e o `*/` adiante
#   (a limpeza antiga comia a chamada) e pelo nome em `U&"..."`: falha só a
#   AVS05c, achada pelo texto sem os comentários (numa passada só) e pelo
#   identificador Unicode.
# Revisão da 0.21.2 (PEND-358 e PEND-359; spec 0021, emenda da PEND-358, e
# spec 0022, RF-J18):
# - 94 (RF-D12c): as cópias das RPCs que podem tirar um administrador ativo
#   (20261225100100 a 20261225100300) sem as linhas
#   `perform privado.travar_se_administrador(...)`: a segunda chamada não
#   espera, e o gatilho dela acha a trava com a primeira e recusa com 55P03
#   em vez de reler a guarda (42501) ou contar de novo (23514): falham
#   TAD23a a TAD23l, TAD23n e a TAD22a;
# - 95 (RF-D12c): o gatilho do último administrador (20261225100000) sem a
#   tentativa da trava: o SQL direto do dono e a RPC contam cada um no
#   próprio instantâneo e a instalação fica sem administrador (TAD23l,
#   TAD23m e TAD23r);
# - 96: o mesmo gatilho sem a conferência do isolamento (TAD23o);
# - 97 (RF-D12d, R0212-07): sem 20261225100400, o aviso no app ao perfil
#   anonimizado (TAD23p);
# - 98 (R0212-02): o teto sem a trava da linha da pessoa (TAD22f);
# - 99 e 100 (RF-J18, R0212-03, a SB-A e a SB-A2 da revisão): a chamadora
#   da Prova 71 atrás de um `$q$'$q$` e de um comentário de linha, e atrás
#   de um `$q$--$q$` na mesma linha: falha só a AVS05c.
# As provas antigas alcançam as cópias novas: 25, 30 e 64 removem também
# 20261225100100 (esperam também a TAD23n), 50 tira a reautenticação também
# de 20261225100100 e 20261225100300, e 87 a 89 trocam as linhas também em
# 20261225100200.
# Revisão da 0.21.3 (PEND-361 e PEND-362; spec 0021, nota da revisão na
# emenda da PEND-358, RF-D12e):
# - 101 (R0213-02): o gatilho do último administrador (20261225100000) com a
#   condição antiga, sem a mudança (a): a remoção do papel conta o
#   administrador de qualquer perfil existente, e a retenção de um
#   administrador desativado, com a trava ocupada, falha nesse titular
#   (TAD23s);
# - 102 (R0213-01): a cópia vigente da retenção (20261226100000) sem a
#   releitura do titular sob trava: a conta reativada enquanto a retenção
#   esperava a linha sai anonimizada (TAD23t);
# - 103: a mesma cópia sem o bloco de exceção por titular: a falha de um
#   titular derruba a execução inteira (TAD23u).
# A 90 espera também a TAD23t.
# Spec 0025 (terceira leva do portal), as funções do solicitante
# (qa/banco/portal-solicitante.sql, POR), cada prova uma linha de forma
# fixa trocada por sed em 20261227100200 (relato) ou 20261227100300
# (leituras):
# - 107: a leitura do INC sem a posse (o atendente responsável lê: POR08b);
# - 108: o relato sem o alcance do portal (POR02b);
# - 109: o relato sem o limite RN-772 (a 31ª passa e a segunda conexão não
#   espera: POR06c e POR07a);
# - 110: a prévia com "será cancelado" sempre verdadeiro (POR13a e POR13d,
#   a paridade com cancelar_minha_requisicao);
# - 111: a leitura do INC sem o filtro das notas ocultas e excluídas
#   (POR09a e POR09c);
# - 112: o relato sem a conferência do relacionado fechado (POR05c);
# - 113: o andamento com o resumo do evento no lugar do texto fixo (POR11a
#   e POR11b);
# - 114: o prazo sem a conferência da previsão no futuro (POR12c e POR12d);
# - 130: privado.nome_de_quem_atende sem o papel (o membro do grupo sem
#   papel sai com nome: POR10e);
# - 131: a leitura do INC sem o lote do perfil isolado e sem pode_ver_tarefa, que também confere o lote (POR08f);
# - 132: a prévia sem a posse (o administrador recebe a prévia: POR13b);
# - 133: o relato sem a posse do relacionado (POR05a);
# - 134: a leitura do INC sem o MFA (POR08g);
# - 135: o relato sem o lote do grupo (POR04j e POR04n);
# - 136: privado.nome_de_quem_atende sem a relação com o registro (o agente
#   observador sai com nome: POR10f).
# As provas antigas alcançam o arquivo novo: a 33 (a reserva do limite sem
# a trava consultiva) espera também a POR07a, e a 77 (usuario_ativo sem a
# conta ativa) também a POR01b, a POR08e e a POR16d.
#
# Provas 300 a 309 (R0220-02 da revisão da 0.22.0), no fim do arquivo: cada
# uma tira uma guarda da spec 0025 e cai só na verificação nova dela:
# - 300: a prévia sem o MFA (POR18a);
# - 301: a prévia sem o lote do perfil isolado e sem pode_ver_tarefa (POR18b);
# - 302 e 303: a busca sem a posse do INC e do RITM no número (POR19a, POR19b);
# - 304: a leitura do INC sem o lote da equipe (POR20a);
# - 305 e 306: a busca sem o filtro de publicado dos artigos e dos itens
#   (POR21a, POR21b);
# - 307 e 308: o prazo sem o filtro do relógio concluído e sem o corte do INC
#   encerrado (POR22a, POR22b);
# - 309: a prévia sem o corte do item terminado (POR18c).
# Spec 0029, fase B (20270101100100, a busca global), cada uma com uma linha
# de forma fixa: a 230 tira o MFA das três funções (ACO02, ACO20a e ACO24a);
# 231 o papel (ACO03); 232 o pode_ver_tarefa (ACO05, ACO05b e ACO06; a ACO31 não cai, o pré-filtro já
# deixa o item irmão de fora); 233 o
# pode_ler_interno da nota privada (ACO07a); 234 o corte da nota oculta e
# excluída (ACO08a a ACO08d); 235 o limite (ACO14); 236 o artigo publicado
# (ACO09); 237 a anonimizada (ACO10a); 238 a demonstração nas pessoas
# (ACO12); 240 a demonstração nos registros (ACO17); 241 a leitura interna no
# nome do grupo (ACO06 e ACO18); 242 a inativa (ACO10b); 243 o lote dos
# artigos (ACO19); 244 o "not sensivel" do atalho (ACO06).
# Fase A (20270101100000): a 239
# o nível das categorias das opções (ACO16); a 245 o papel da lista
# (ACO21); a 246 a leitura interna por linha da lista (ACO22); a 247 o lote
# da lista (ACO23); a 248 o papel das opções (ACO25a e ACO25b); a 249 o lote
# e o alcance dos portais e o lote dos serviços das opções (ACO26a, ACO26b
# e ACO27). A 13 espera também a ACO01a e a ACO01c e a
# 77, a ACO01b e a ACO01d.
#
# Como rodar (a máquina está em regressao-selecao.sh e regressao-paralela.sh;
# as provas continuam aqui):
#   npm run db:ensaio:regressao          # todas, PARALELO processos
#   PARALELO=4 npm run db:ensaio:regressao
#   PROVAS="104 105 300" npm run db:ensaio:regressao
#   PROVAS_DESDE=<commit> npm run db:ensaio:regressao
# Prova nova: a função e a chamada provar_sem no fim, como sempre. Prova
# escrita em linha precisa do `if executar N; then` ... `fi`.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
RAIZ="$(cd "$AQUI/../.." && pwd)"
# Seleção e execução em paralelo (PROVAS, PROVAS_DESDE, PARALELO).
source "$AQUI/regressao-selecao.sh"
if executar 1; then
CORRECAO="20261205140000"
# AUT42 também falha lá: a tabela privado.senhas_conhecidas nem existe.
ESPERADAS="AUT31 AUT32 AUT33 AUT36 AUT37 AUT38 AUT39 AUT40 AUT42"

PASTA="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao.XXXXXX")"
trap 'rm -rf "$PASTA"' EXIT
chmod 755 "$PASTA"
for f in "$RAIZ"/supabase/migrations/*.sql; do
  n="$(basename "$f")"
  [[ "$n" < "$CORRECAO" ]] && cp "$f" "$PASTA/$n"
done
chmod 644 "$PASTA"/*.sql

set +e
SAIDA="$(MIGRACOES="$PASTA" bash "$RODAR" 2>&1)"
CODIGO=$?
set -e

FALHAS="$(printf '%s\n' "$SAIDA" | sed -n 's/^FALHOU: \(AUT[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
OUTRAS="$(printf '%s\n' "$SAIDA" | grep '^FALHOU: ' | grep -v '^FALHOU: AUT' || true)"
echo "$SAIDA" | grep -E '^(migrações:|TOTAL=)' || true
echo "sem $CORRECAO, falharam: ${FALHAS:-nenhuma}"

if [ "$CODIGO" -eq 0 ] || [ "$FALHAS" != "$ESPERADAS" ] || [ -n "$OUTRAS" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS" >&2
  [ -n "$OUTRAS" ] && echo "$OUTRAS" >&2
  exit 1
fi
echo "✅ os ataques passam sem a correção e são barrados com ela"
fi

# Prova 2 (spec 0004).
if executar 2; then
GRAFO="20261205150000_cria_transicoes_e_acoes_de_registro.sql"
ESPERADAS2="REG01 REG02 REG06 REG26 REG54"
PASTA2="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao2.XXXXXX")"
trap 'rm -rf "$PASTA" "$PASTA2"' EXIT
chmod 755 "$PASTA2"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA2/"
printf '\n%s\n%s\n' 'drop trigger if exists trg_tarefas_transicao on public.tarefas;' \
  'drop trigger if exists trg_aprovacoes_transicao on public.aprovacoes;' >>"$PASTA2/$GRAFO"
chmod 644 "$PASTA2"/*.sql

set +e
SAIDA2="$(MIGRACOES="$PASTA2" bash "$RODAR" 2>&1)"
CODIGO2=$?
set -e

FALHAS2="$(printf '%s\n' "$SAIDA2" | sed -n 's/^FALHOU: \(REG[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
OUTRAS2="$(printf '%s\n' "$SAIDA2" | grep '^FALHOU: ' | grep -v '^FALHOU: REG' || true)"
echo "$SAIDA2" | grep -E '^TOTAL=' | tail -1 || true
echo "sem os gatilhos de transição, falharam: ${FALHAS2:-nenhuma}"

if [ "$CODIGO2" -eq 0 ] || [ "$FALHAS2" != "$ESPERADAS2" ] || [ -n "$OUTRAS2" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS2" >&2
  [ -n "$OUTRAS2" ] && echo "$OUTRAS2" >&2
  printf '%s\n' "$SAIDA2" | tail -20 >&2
  exit 1
fi
echo "✅ o banco recusa a transição fora do grafo, e o ensaio prova"
fi

# Prova 3 (RN-021).
if executar 3; then
LIMITE="20261206100000_limita_problema_por_incidente.sql"
ESPERADAS3="REG60 REG63 REG64"
PASTA3="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao3.XXXXXX")"
trap 'rm -rf "$PASTA" "$PASTA2" "$PASTA3"' EXIT
chmod 755 "$PASTA3"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA3/"
rm "$PASTA3/$LIMITE"
chmod 644 "$PASTA3"/*.sql

set +e
SAIDA3="$(MIGRACOES="$PASTA3" bash "$RODAR" 2>&1)"
CODIGO3=$?
set -e

FALHAS3="$(printf '%s\n' "$SAIDA3" | sed -n 's/^FALHOU: \(REG[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
OUTRAS3="$(printf '%s\n' "$SAIDA3" | grep '^FALHOU: ' | grep -v '^FALHOU: REG' || true)"
echo "$SAIDA3" | grep -E '^TOTAL=' | tail -1 || true
echo "sem $LIMITE, falharam: ${FALHAS3:-nenhuma}"

if [ "$CODIGO3" -eq 0 ] || [ "$FALHAS3" != "$ESPERADAS3" ] || [ -n "$OUTRAS3" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS3" >&2
  [ -n "$OUTRAS3" ] && echo "$OUTRAS3" >&2
  printf '%s\n' "$SAIDA3" | tail -20 >&2
  exit 1
fi
echo "✅ o banco recusa o segundo problema do incidente, e o ensaio prova"
fi

# Prova 4 (spec 0005, REV-031).
if executar 4; then
DESPACHO="20261206120000_cria_despacho_e_agenda_de_jobs.sql"
ESPERADAS4="DSP12 DSP13 DSP15 DSP16"
PASTA4="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao4.XXXXXX")"
trap 'rm -rf "$PASTA" "$PASTA2" "$PASTA3" "$PASTA4" "${PASTA5:-}" "${PASTA6:-}"' EXIT
chmod 755 "$PASTA4"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA4/"
sed -i "s/('pendente', 'falhou', 'enviando')/('pendente', 'falhou', 'enviando', 'bloqueada_nota_privada')/g" "$PASTA4/$DESPACHO"
chmod 644 "$PASTA4"/*.sql

set +e
SAIDA4="$(MIGRACOES="$PASTA4" bash "$RODAR" 2>&1)"
CODIGO4=$?
set -e

FALHAS4="$(printf '%s\n' "$SAIDA4" | sed -n 's/^FALHOU: \(DSP[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
OUTRAS4="$(printf '%s\n' "$SAIDA4" | grep '^FALHOU: ' | grep -v '^FALHOU: DSP' || true)"
echo "$SAIDA4" | grep -E '^TOTAL=' | tail -1 || true
echo "com a reserva sabotada, falharam: ${FALHAS4:-nenhuma}"

if [ "$CODIGO4" -eq 0 ] || [ "$FALHAS4" != "$ESPERADAS4" ] || [ -n "$OUTRAS4" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS4" >&2
  [ -n "$OUTRAS4" ] && echo "$OUTRAS4" >&2
  printf '%s\n' "$SAIDA4" | tail -20 >&2
  exit 1
fi
echo "✅ a linha bloqueada por nota privada fica fora da reserva, e o ensaio prova"
fi

# Prova 5 (spec 0006, token cruzado).
if executar 5; then
API="20261206140000_cria_funcoes_da_api_e_dos_webhooks.sql"
ESPERADAS5="INT02"
PASTA5="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao5.XXXXXX")"
chmod 755 "$PASTA5"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA5/"
sed -i "s/and o.tipo = 'api_rest' and o.modo_autenticacao = 'chave_api'/and true/" "$PASTA5/$API"
grep -q "and o.tipo = 'api_rest'" "$PASTA5/$API" && { echo "❌ a sabotagem da Prova 5 não pegou" >&2; exit 1; }
chmod 644 "$PASTA5"/*.sql

set +e
SAIDA5="$(MIGRACOES="$PASTA5" bash "$RODAR" 2>&1)"
CODIGO5=$?
set -e

FALHAS5="$(printf '%s\n' "$SAIDA5" | sed -n 's/^FALHOU: \(INT[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
OUTRAS5="$(printf '%s\n' "$SAIDA5" | grep '^FALHOU: ' | grep -v '^FALHOU: INT' || true)"
echo "$SAIDA5" | grep -E '^TOTAL=' | tail -1 || true
echo "com a autenticação da API sem o filtro de tipo, falharam: ${FALHAS5:-nenhuma}"

if [ "$CODIGO5" -eq 0 ] || [ "$FALHAS5" != "$ESPERADAS5" ] || [ -n "$OUTRAS5" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS5" >&2
  [ -n "$OUTRAS5" ] && echo "$OUTRAS5" >&2
  printf '%s\n' "$SAIDA5" | tail -20 >&2
  exit 1
fi
echo "✅ o token de webhook não autentica na API, e o ensaio prova"
fi

# Prova 6 (spec 0006, autenticação genérica removida).
if executar 6; then
REMOCAO="20261206150000_remove_autenticacao_generica_da_integracao.sql"
ESPERADAS6="INT45"
PASTA6="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao6.XXXXXX")"
chmod 755 "$PASTA6"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA6/"
[ -f "$PASTA6/$REMOCAO" ] || { echo "❌ a migração $REMOCAO não está na pasta" >&2; exit 1; }
rm "$PASTA6/$REMOCAO"
chmod 644 "$PASTA6"/*.sql

set +e
SAIDA6="$(MIGRACOES="$PASTA6" bash "$RODAR" 2>&1)"
CODIGO6=$?
set -e
rm -rf "$PASTA6"

FALHAS6="$(printf '%s\n' "$SAIDA6" | sed -n 's/^FALHOU: \([A-Z]*[0-9]*\) .*/\1/p' | sort | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA6" | grep -E '^TOTAL=' | tail -1 || true
echo "sem $REMOCAO, falharam: ${FALHAS6:-nenhuma}"

if [ "$CODIGO6" -eq 0 ] || [ "$FALHAS6" != "$ESPERADAS6" ]; then
  echo "❌ esperado: falhar exatamente $ESPERADAS6" >&2
  printf '%s\n' "$SAIDA6" | tail -20 >&2
  exit 1
fi
echo "✅ a autenticação genérica que aceitava token de webhook não existe mais, e o ensaio prova"
fi

# Prova 7 (spec 0007, limite do carrinho).
if executar 7; then
LIMITE7="20261207100100_limita_carrinho.sql"
ESPERADAS7="CAT06a CAT06b CAT06c"
PASTA7="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao7.XXXXXX")"
chmod 755 "$PASTA7"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA7/"
[ -f "$PASTA7/$LIMITE7" ] || { echo "❌ a migração $LIMITE7 não está na pasta" >&2; exit 1; }
rm "$PASTA7/$LIMITE7"
chmod 644 "$PASTA7"/*.sql

set +e
SAIDA7="$(MIGRACOES="$PASTA7" bash "$RODAR" 2>&1)"
CODIGO7=$?
set -e
rm -rf "$PASTA7"

FALHAS7="$(printf '%s\n' "$SAIDA7" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA7" | grep -E '^TOTAL=' | tail -1 || true
echo "sem $LIMITE7, falharam: ${FALHAS7:-nenhuma}"

if [ "$CODIGO7" -eq 0 ] || [ "$FALHAS7" != "$ESPERADAS7" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS7" >&2
  printf '%s\n' "$SAIDA7" | tail -20 >&2
  exit 1
fi
echo "✅ o banco recusa o carrinho acima do limite gravado pela Data API, e o ensaio prova"
fi

# Prova 8 (spec 0007, autoaprovação).
if executar 8; then
FLUXO="20261207100000_cria_catalogo_carrinho_e_fluxo.sql"
ESPERADAS8="CAT08a CAT08b R002b R002g v002d"
PASTA8="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao8.XXXXXX")"
chmod 755 "$PASTA8"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA8/"
sed -i 's/v_excluidos := array\[v_ritm.solicitante_id, v_ritm.beneficiario_id\];/v_excluidos := array[v_ritm.beneficiario_id];/' "$PASTA8/$FLUXO"
grep -q 'v_excluidos := array\[v_ritm.beneficiario_id\];' "$PASTA8/$FLUXO" || { echo "❌ a sabotagem da Prova 8 não pegou" >&2; exit 1; }
# A cópia vigente de criar_aprovacoes_nivel (spec 0028, E6) leva a mesma linha.
FLUXO_EM_NOME="20270107100000_exclui_da_aprovacao_quem_abriu_em_nome.sql"
sed -i 's/v_excluidos := array\[v_ritm.solicitante_id, v_ritm.beneficiario_id\];/v_excluidos := array[v_ritm.beneficiario_id];/' "$PASTA8/$FLUXO_EM_NOME"
grep -q 'v_excluidos := array\[v_ritm.beneficiario_id\];' "$PASTA8/$FLUXO_EM_NOME" || { echo "❌ a sabotagem da Prova 8 não pegou na cópia" >&2; exit 1; }
chmod 644 "$PASTA8"/*.sql

set +e
SAIDA8="$(MIGRACOES="$PASTA8" bash "$RODAR" 2>&1)"
CODIGO8=$?
set -e
rm -rf "$PASTA8"

FALHAS8="$(printf '%s\n' "$SAIDA8" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA8" | grep -E '^TOTAL=' | tail -1 || true
echo "com a exclusão do solicitante sabotada, falharam: ${FALHAS8:-nenhuma}"

if [ "$CODIGO8" -eq 0 ] || [ "$FALHAS8" != "$ESPERADAS8" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS8" >&2
  printf '%s\n' "$SAIDA8" | tail -20 >&2
  exit 1
fi
echo "✅ solicitante e beneficiário nunca recebem a APR do próprio pedido, e o ensaio prova"
fi

# Prova 9 (spec 0008, exportação só do titular).
if executar 9; then
EXPORTACAO="20261208100300_cria_exportacao_do_titular.sql"
ESPERADAS9="LGP12a LGP12b"
PASTA9="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao9.XXXXXX")"
chmod 755 "$PASTA9"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA9/"
sed -i 's/and (t.solicitante_id = v_uid or ir.beneficiario_id = v_uid)/and true/' "$PASTA9/$EXPORTACAO"
grep -q '^       and true$' "$PASTA9/$EXPORTACAO" || { echo "❌ a sabotagem da Prova 9 não pegou" >&2; exit 1; }
chmod 644 "$PASTA9"/*.sql

set +e
SAIDA9="$(MIGRACOES="$PASTA9" bash "$RODAR" 2>&1)"
CODIGO9=$?
set -e
rm -rf "$PASTA9"

FALHAS9="$(printf '%s\n' "$SAIDA9" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA9" | grep -E '^TOTAL=' | tail -1 || true
echo "com o filtro do titular sabotado, falharam: ${FALHAS9:-nenhuma}"

if [ "$CODIGO9" -eq 0 ] || [ "$FALHAS9" != "$ESPERADAS9" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS9" >&2
  printf '%s\n' "$SAIDA9" | tail -20 >&2
  exit 1
fi
echo "✅ a exportação leva só os dados do titular, e o ensaio prova"
fi

# Prova 10 (spec 0008, trilha redigida).
if executar 10; then
REDACAO="20261208100100"
ESPERADAS10="LGP05h LGP09l LGP09m LGP11a"
PASTA10="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao10.XXXXXX")"
chmod 755 "$PASTA10"
for f in "$RAIZ"/supabase/migrations/*.sql; do
  n="$(basename "$f")"
  [[ "$n" == "$REDACAO"_* ]] || cp "$f" "$PASTA10/$n"
done
[ ! -e "$PASTA10/${REDACAO}_redige_auditoria_anonimizada.sql" ] || { echo "❌ a Prova 10 não tirou a migração" >&2; exit 1; }
chmod 644 "$PASTA10"/*.sql

set +e
SAIDA10="$(MIGRACOES="$PASTA10" bash "$RODAR" 2>&1)"
CODIGO10=$?
set -e
rm -rf "$PASTA10"

FALHAS10="$(printf '%s\n' "$SAIDA10" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA10" | grep -E '^TOTAL=' | tail -1 || true
echo "sem $REDACAO, falharam: ${FALHAS10:-nenhuma}"

if [ "$CODIGO10" -eq 0 ] || [ "$FALHAS10" != "$ESPERADAS10" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS10" >&2
  printf '%s\n' "$SAIDA10" | tail -20 >&2
  exit 1
fi
echo "✅ a trilha de perfil e registro anonimizados sai redigida, e o ensaio prova"
fi

# Prova 11 (spec 0009, agendada só com o conjunto aprovado).
if executar 11; then
GUARDAS="20261209100100_protege_avanco_de_problemas_e_mudancas.sql"
ESPERADAS11="MUD13a MUD13b"
PASTA11="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao11.XXXXXX")"
chmod 755 "$PASTA11"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA11/"
sed -i 's/elsif not privado.aprovacao_mudanca_concluida(new.id) then/elsif false then/' "$PASTA11/$GUARDAS"
grep -q 'elsif false then' "$PASTA11/$GUARDAS" || { echo "❌ a sabotagem da Prova 11 não pegou" >&2; exit 1; }
chmod 644 "$PASTA11"/*.sql

set +e
SAIDA11="$(MIGRACOES="$PASTA11" bash "$RODAR" 2>&1)"
CODIGO11=$?
set -e
rm -rf "$PASTA11"

FALHAS11="$(printf '%s\n' "$SAIDA11" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA11" | grep -E '^TOTAL=' | tail -1 || true
echo "com a conferência do conjunto sabotada, falharam: ${FALHAS11:-nenhuma}"

if [ "$CODIGO11" -eq 0 ] || [ "$FALHAS11" != "$ESPERADAS11" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS11" >&2
  printf '%s\n' "$SAIDA11" | tail -20 >&2
  exit 1
fi
echo "✅ a mudança só chega a agendada com o conjunto aprovado, e o ensaio prova"
fi
#
# Prova 12 (spec 0010, leitura do artigo pela visibilidade e pelo portal).
if executar 12; then
LEITURA="20261210100100_protege_leitura_de_artigos.sql"
ESPERADAS12="KB07a KB07d R005b S005a S005b w005a w005d"
PASTA12="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao12.XXXXXX")"
chmod 755 "$PASTA12"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA12/"
sed -i "s/(estado = 'publicado' and visibilidade in ('portal', 'publico') and privado.artigo_alcanca_portal(id))/(estado = 'publicado')/" "$PASTA12/$LEITURA"
grep -q "^    (estado = 'publicado')$" "$PASTA12/$LEITURA" || { echo "❌ a sabotagem da Prova 12 não pegou" >&2; exit 1; }
chmod 644 "$PASTA12"/*.sql

set +e
SAIDA12="$(MIGRACOES="$PASTA12" bash "$RODAR" 2>&1)"
CODIGO12=$?
set -e
rm -rf "$PASTA12"

FALHAS12="$(printf '%s\n' "$SAIDA12" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA12" | grep -E '^TOTAL=' | tail -1 || true
echo "com a visibilidade do artigo sabotada, falharam: ${FALHAS12:-nenhuma}"

if [ "$CODIGO12" -eq 0 ] || [ "$FALHAS12" != "$ESPERADAS12" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS12" >&2
  printf '%s\n' "$SAIDA12" | tail -20 >&2
  exit 1
fi
echo "✅ o artigo interno e o de portal restrito não vazam para o leitor do portal, e o ensaio prova"
fi

# Prova 13 (spec 0011, corte das sessões encerradas pelo administrador).
if executar 13; then
CORTE="20261211100200_corta_sessoes_encerradas.sql"
ESPERADAS13="ACO01a ACO01c ADM14a ADM14b ADM14c ADM14d AIB17b AIB19b CDP03b CDP05a CSG13g1 CSG13g2 CSG13g3 CSN25a CSN27c TAD20e"
PASTA13="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao13.XXXXXX")"
chmod 755 "$PASTA13"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA13/"
rm -f "$PASTA13/$CORTE"
[ ! -f "$PASTA13/$CORTE" ] || { echo "❌ a remoção da Prova 13 não pegou" >&2; exit 1; }
chmod 644 "$PASTA13"/*.sql

set +e
SAIDA13="$(MIGRACOES="$PASTA13" bash "$RODAR" 2>&1)"
CODIGO13=$?
set -e
rm -rf "$PASTA13"

FALHAS13="$(printf '%s\n' "$SAIDA13" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA13" | grep -E '^TOTAL=' | tail -1 || true
echo "sem o corte de sessões, falharam: ${FALHAS13:-nenhuma}"

if [ "$CODIGO13" -eq 0 ] || [ "$FALHAS13" != "$ESPERADAS13" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS13" >&2
  printf '%s\n' "$SAIDA13" | tail -20 >&2
  exit 1
fi
echo "✅ a sessão anterior ao corte deixa de valer no banco, e o ensaio prova"
fi

# Prova 14 (spec 0012, anonimização completa).
if executar 14; then
ANON="20261212100300_completa_anonimizacao.sql"
ESPERADAS14="CNT14a CNT14b CNT14c CNT14d CNT14e CNT14f"
PASTA14="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao14.XXXXXX")"
chmod 755 "$PASTA14"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA14/"
rm -f "$PASTA14/$ANON"
[ ! -f "$PASTA14/$ANON" ] || { echo "❌ a remoção da Prova 14 não pegou" >&2; exit 1; }
chmod 644 "$PASTA14"/*.sql

set +e
SAIDA14="$(MIGRACOES="$PASTA14" bash "$RODAR" 2>&1)"
CODIGO14=$?
set -e
rm -rf "$PASTA14"

FALHAS14="$(printf '%s\n' "$SAIDA14" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA14" | grep -E '^TOTAL=' | tail -1 || true
echo "sem a anonimização completa, falharam: ${FALHAS14:-nenhuma}"

if [ "$CODIGO14" -eq 0 ] || [ "$FALHAS14" != "$ESPERADAS14" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS14" >&2
  printf '%s\n' "$SAIDA14" | tail -20 >&2
  exit 1
fi
echo "✅ a anonimização não deixa nome nem e-mail no convite, e o ensaio prova"
fi

# Prova 15 (spec 0013, guarda do valor do parâmetro).
if executar 15; then
GUARDA="20261213100200_protege_parametros.sql"
ESPERADAS15="CFG03a CFG03b CFG03c CFG03d CFG03e CFG03f"
PASTA15="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao15.XXXXXX")"
chmod 755 "$PASTA15"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA15/"
rm -f "$PASTA15/$GUARDA"
[ ! -f "$PASTA15/$GUARDA" ] || { echo "❌ a remoção da Prova 15 não pegou" >&2; exit 1; }
chmod 644 "$PASTA15"/*.sql

set +e
SAIDA15="$(MIGRACOES="$PASTA15" bash "$RODAR" 2>&1)"
CODIGO15=$?
set -e
rm -rf "$PASTA15"

FALHAS15="$(printf '%s\n' "$SAIDA15" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA15" | grep -E '^TOTAL=' | tail -1 || true
echo "sem a guarda do parâmetro, falharam: ${FALHAS15:-nenhuma}"

if [ "$CODIGO15" -eq 0 ] || [ "$FALHAS15" != "$ESPERADAS15" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS15" >&2
  printf '%s\n' "$SAIDA15" | tail -20 >&2
  exit 1
fi
echo "✅ o valor do parâmetro é guardado pelo banco, também para o dono, e o ensaio prova"
fi

# Prova 16 (spec 0013, a demonstração vem da instalação, não de quem chama).
if executar 16; then
LEITURA="20261213100400_le_permite_demo_do_banco.sql"
ESPERADAS16="CFG12a CFG12b CFG12e"
PASTA16="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao16.XXXXXX")"
chmod 755 "$PASTA16"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA16/"
rm -f "$PASTA16/$LEITURA"
[ ! -f "$PASTA16/$LEITURA" ] || { echo "❌ a remoção da Prova 16 não pegou" >&2; exit 1; }
chmod 644 "$PASTA16"/*.sql

set +e
SAIDA16="$(MIGRACOES="$PASTA16" bash "$RODAR" 2>&1)"
CODIGO16=$?
set -e
rm -rf "$PASTA16"

FALHAS16="$(printf '%s\n' "$SAIDA16" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA16" | grep -E '^TOTAL=' | tail -1 || true
echo "sem a leitura da instalação, falharam: ${FALHAS16:-nenhuma}"

if [ "$CODIGO16" -eq 0 ] || [ "$FALHAS16" != "$ESPERADAS16" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS16" >&2
  printf '%s\n' "$SAIDA16" | tail -20 >&2
  exit 1
fi
echo "✅ a demonstração do checklist vem da instalação, não do parâmetro de quem chama, e o ensaio prova"
fi

# Prova 17 (spec 0014, o destino do webhook guardado pelo banco).
if executar 17; then
DESTINO="20261214100300_protege_destino_de_webhook.sql"
ESPERADAS17="SAI05a SAI05b SAI05c SAI05d SAI05e SAI05f SAI05g SAI05h"
PASTA17="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao17.XXXXXX")"
chmod 755 "$PASTA17"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA17/"
rm -f "$PASTA17/$DESTINO"
[ ! -f "$PASTA17/$DESTINO" ] || { echo "❌ a remoção da Prova 17 não pegou" >&2; exit 1; }
chmod 644 "$PASTA17"/*.sql

set +e
SAIDA17="$(MIGRACOES="$PASTA17" bash "$RODAR" 2>&1)"
CODIGO17=$?
set -e
rm -rf "$PASTA17"

FALHAS17="$(printf '%s\n' "$SAIDA17" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA17" | grep -E '^TOTAL=' | tail -1 || true
echo "sem a guarda do destino, falharam: ${FALHAS17:-nenhuma}"

if [ "$CODIGO17" -eq 0 ] || [ "$FALHAS17" != "$ESPERADAS17" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS17" >&2
  printf '%s\n' "$SAIDA17" | tail -20 >&2
  exit 1
fi
echo "✅ o destino do webhook de saída é guardado pelo banco, também para o dono, e o ensaio prova"
fi

# Prova 18 (spec 0016, a fila do canal do Teams guardada pelo banco).
if executar 18; then
GUARDA_CANAL="20261216100300_protege_saida_ao_canal.sql"
ESPERADAS18="CAN08a CAN08b CAN08c CAN08d CAN08e CAN08f CAN08g"
PASTA18="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao18.XXXXXX")"
chmod 755 "$PASTA18"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA18/"
rm -f "$PASTA18/$GUARDA_CANAL"
[ ! -f "$PASTA18/$GUARDA_CANAL" ] || { echo "❌ a remoção da Prova 18 não pegou" >&2; exit 1; }
chmod 644 "$PASTA18"/*.sql

set +e
SAIDA18="$(MIGRACOES="$PASTA18" bash "$RODAR" 2>&1)"
CODIGO18=$?
set -e
rm -rf "$PASTA18"

FALHAS18="$(printf '%s\n' "$SAIDA18" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA18" | grep -E '^TOTAL=' | tail -1 || true
echo "sem a guarda da fila do canal, falharam: ${FALHAS18:-nenhuma}"

if [ "$CODIGO18" -eq 0 ] || [ "$FALHAS18" != "$ESPERADAS18" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS18" >&2
  printf '%s\n' "$SAIDA18" | tail -20 >&2
  exit 1
fi
echo "✅ a fila do canal do Teams é guardada pelo banco, também para o dono, e o ensaio prova"
fi

# Prova 19 (spec 0017, o limite de e-mails por hora guardado pelo banco).
if executar 19; then
LIMITE_EMAIL="20261217100200_limita_emails_por_hora.sql"
LIMITE_EMAIL_REVISTO="20261217100800_ajusta_limite_de_email.sql"
ESPERADAS19="LIM04a LIM04b LIM04c LIM04d LIM04e LIM14a LIM14b LIM14d"
PASTA19="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao19.XXXXXX")"
chmod 755 "$PASTA19"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA19/"
rm -f "$PASTA19/$LIMITE_EMAIL" "$PASTA19/$LIMITE_EMAIL_REVISTO"
[ ! -f "$PASTA19/$LIMITE_EMAIL" ] && [ ! -f "$PASTA19/$LIMITE_EMAIL_REVISTO" ] \
  || { echo "❌ a remoção da Prova 19 não pegou" >&2; exit 1; }
chmod 644 "$PASTA19"/*.sql

set +e
SAIDA19="$(MIGRACOES="$PASTA19" bash "$RODAR" 2>&1)"
CODIGO19=$?
set -e
rm -rf "$PASTA19"

FALHAS19="$(printf '%s\n' "$SAIDA19" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA19" | grep -E '^TOTAL=' | tail -1 || true
echo "sem o limite de e-mails por hora, falharam: ${FALHAS19:-nenhuma}"

if [ "$CODIGO19" -eq 0 ] || [ "$FALHAS19" != "$ESPERADAS19" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS19" >&2
  printf '%s\n' "$SAIDA19" | tail -20 >&2
  exit 1
fi
echo "✅ o limite de 20 e-mails por hora é do banco, também para o dono, e o ensaio prova"
fi

# Prova 20 (spec 0017, as condições da regra guardadas pelo banco).
if executar 20; then
GUARDA_CONDICOES="20261217100300_protege_condicoes_de_regra.sql"
ESPERADAS20="LIM08a LIM08b LIM08c LIM08d LIM08e"
PASTA20="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao20.XXXXXX")"
chmod 755 "$PASTA20"
cp "$RAIZ"/supabase/migrations/*.sql "$PASTA20/"
rm -f "$PASTA20/$GUARDA_CONDICOES"
[ ! -f "$PASTA20/$GUARDA_CONDICOES" ] || { echo "❌ a remoção da Prova 20 não pegou" >&2; exit 1; }
chmod 644 "$PASTA20"/*.sql

set +e
SAIDA20="$(MIGRACOES="$PASTA20" bash "$RODAR" 2>&1)"
CODIGO20=$?
set -e
rm -rf "$PASTA20"

FALHAS20="$(printf '%s\n' "$SAIDA20" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
echo "$SAIDA20" | grep -E '^TOTAL=' | tail -1 || true
echo "sem a guarda das condições da regra, falharam: ${FALHAS20:-nenhuma}"

if [ "$CODIGO20" -eq 0 ] || [ "$FALHAS20" != "$ESPERADAS20" ]; then
  echo "❌ esperado: falharem exatamente $ESPERADAS20" >&2
  printf '%s\n' "$SAIDA20" | tail -20 >&2
  exit 1
fi
echo "✅ as condições da regra de notificação são guardadas pelo banco, também para o dono, e o ensaio prova"
fi

# Provas 21 a 33 (correções das revisões das specs 0017 e 0019). provar_sem N
# "descrição" "esperadas" PREPARO: copia as migrações, roda PREPARO na
# pasta (remove ou troca um arquivo) e exige que falhem exatamente as
# esperadas.
CONFERENCIA_COPIA="conferir-instalacao.ts"
provar_sem() {
  executar "$1" || return 0
  [ -z "${PROVA_MAPA:-}" ] || export PROVA_ESPERADAS="$3"
  local n="$1" descricao="$2" esperadas="$3" preparo="$4" pasta saida codigo falhas conferencia
  pasta="$(mktemp -d "${TMPDIR:-/tmp}/feedsm-regressao$n.XXXXXX")"
  chmod 755 "$pasta"
  cp "$RAIZ"/supabase/migrations/*.sql "$pasta/"
  "$preparo" "$pasta" || { echo "❌ o preparo da Prova $n não pegou" >&2; rm -rf "$pasta"; exit 1; }
  chmod 644 "$pasta"/*.sql
  # A cópia sabotada do script de conferência (Prova 72) vale só para esta
  # prova: fica na pasta dela, que some no fim.
  conferencia="$RAIZ/scripts/provisionar/conferir-instalacao.ts"
  [ -f "$pasta/$CONFERENCIA_COPIA" ] && conferencia="$pasta/$CONFERENCIA_COPIA"
  set +e
  saida="$(MIGRACOES="$pasta" CONFERENCIA_DA_INSTALACAO="$conferencia" bash "$RODAR" 2>&1)"
  codigo=$?
  set -e
  rm -rf "$pasta"
  falhas="$(printf '%s\n' "$saida" | sed -n 's/^FALHOU: \([A-Za-z]*[0-9]*[a-z0-9]*\) .*/\1/p' | LC_ALL=C sort -u | tr '\n' ' ' | sed 's/ $//')"
  echo "$saida" | grep -E '^TOTAL=' | tail -1 || true
  echo "Prova $n, $descricao, falharam: ${falhas:-nenhuma}"
  if [ "$codigo" -eq 0 ] || [ "$falhas" != "$esperadas" ]; then
    echo "❌ esperado: falharem exatamente $esperadas" >&2
    printf '%s\n' "$saida" | tail -20 >&2
    exit 1
  fi
  echo "✅ Prova $n: o ensaio pega o furo sem a correção"
}

remover() { local pasta="$1"; shift; for f in "$@"; do rm -f "$pasta/$f"; [ ! -f "$pasta/$f" ] || return 1; done; }
TRAVA_EMAIL="20261217100600_cria_trava_do_limite_de_email.sql"
# A trava do limite sabotada: a que espera (Prova 23) e nenhuma (Prova 24),
# as duas com a mesma conferência do isolamento.
trava_sabotada() {
  local pasta="$1" corpo="$2"
  cat >"$pasta/$TRAVA_EMAIL" <<SQL
create or replace function privado.travar_endereco_de_email(p_destino text) returns boolean
language plpgsql security definer set search_path = ''
as \$\$
begin
  if current_setting('transaction_isolation') <> 'read committed' then
    return false;
  end if;
  $corpo
  return true;
end;
\$\$;
revoke execute on function privado.travar_endereco_de_email(text) from public, anon, authenticated;
SQL
  grep -q 'pg_try_advisory_xact_lock' "$pasta/$TRAVA_EMAIL" && return 1
  return 0
}
prova21() { remover "$1" 20261217100400_limita_testes_por_hora.sql; }
prova22() { remover "$1" 20261217100900_reconfere_reenvio.sql 20261217101200_reconfere_eventos_agrupados_no_reenvio.sql; }
prova23() { trava_sabotada "$1" "perform pg_advisory_xact_lock(hashtextextended('fila_envios.email:' || lower(p_destino), 0));"; }
prova24() { trava_sabotada "$1" "-- sem trava"; }
# Spec 0021: a migração 3 recria definir_papeis_usuario a partir de
# 20261217101300; as Provas 25 e 30 a removem também.
REAUT_PAPEIS="20261220100200_exige_reautenticacao_nos_papeis.sql"
# PEND-358 (spec 0021, emenda da PEND-358): as cópias com a trava dos
# administradores no começo. Cada prova que remove ou troca a cópia anterior
# de uma dessas funções remove ou troca também a daqui.
TRAVA_ADMINISTRADORES="20261225100000_cria_trava_dos_administradores.sql"
TRAVA_PAPEIS="20261225100100_trava_administradores_nos_papeis.sql"
TRAVA_CONFERIDOS="20261225100200_trava_administradores_na_troca_conferida.sql"
TRAVA_CONTAS="20261225100300_trava_administradores_nas_acoes_de_conta.sql"
AVISO_A_ANONIMIZADO="20261225100400_descarta_aviso_a_anonimizado.sql"
# 0.20.3 (PEND-296): as cópias dos chamadores com o aviso por tipo. Cada
# prova que remove ou troca a cópia anterior de um chamador remove ou troca
# também a cópia daqui.
AVISO_POR_TIPO="20261222100000_cria_aviso_de_seguranca_por_tipo.sql"
AVISO_CADASTRO="20261222100100_avisa_cadastro_do_segundo_fator_por_tipo.sql"
AVISO_BLOQUEIO="20261222100200_avisa_bloqueio_do_segundo_fator_por_tipo.sql"
AVISO_PAPEIS="20261222100300_avisa_papeis_por_tipo.sql"
AVISO_DESBLOQUEIO="20261222100400_avisa_desbloqueio_por_tipo.sql"
# PEND-232: a cópia de avisar_seguranca_por_tipo com o tipo da administração
# (as Provas 65, 66 e 70 trocam as linhas da janela nas duas cópias) e a
# cópia de registrar_teto_do_segundo_fator que o chama (as Provas 37 e 64
# a alcançam; a 86 tira dela só a chamada nova).
AVISO_POR_TIPO_ADMINISTRACAO="20261223200000_cria_aviso_do_bloqueio_a_administracao.sql"
AVISO_TETO_ADMINISTRACAO="20261223200100_avisa_administracao_no_teto_do_segundo_fator.sql"
# PEND-353: a cópia vigente do teto com a trava sem a chave (as Provas 37,
# 64 e 86 a alcançam junto da anterior; a 91 devolve a trava ao modo antigo)
# e a de privado.perfil_para_gravar (a 90).
TETO_SEM_CHAVE="20261224100100_trava_teto_sem_a_chave.sql"
PERFIL_SEM_CHAVE="20261224100000_trava_perfil_sem_a_chave.sql"
REPASSE_SENSIVEL="20261231100350_repasse_pula_delegacao_no_registro_sensivel.sql"
REPASSE_EM_NOME="20270107100100_repasse_nao_devolve_a_quem_abriu_em_nome.sql"
prova25() { remover "$1" 20261217100500_isenta_avisos_de_seguranca_e_repasse.sql 20261217101300_agrupa_avisos_de_seguranca.sql "$REAUT_PAPEIS" "$AVISO_PAPEIS" "$TRAVA_PAPEIS" "$REPASSE_SENSIVEL" "$REPASSE_EM_NOME"; }
prova26() { remover "$1" 20261217101100_compara_condicoes_como_numero.sql; }
prova27() { remover "$1" 20261217101000_completa_resumo_da_hora.sql; }
# A trava de verdade (cópia de 20261217100600) sem as três linhas que
# conferem o isolamento; o resto, inclusive a espera curta, fica.
prova28() {
  local arquivo="$1/$TRAVA_EMAIL"
  sed -i "/if current_setting('transaction_isolation')/,/end if;/d" "$arquivo"
  ! grep -q 'transaction_isolation' "$arquivo" && grep -q 'pg_try_advisory_xact_lock' "$arquivo" \
    && grep -q 'feedsm_limite.esperou' "$arquivo"
}
prova29() { remover "$1" 20261217101200_reconfere_eventos_agrupados_no_reenvio.sql; }
prova30() { remover "$1" 20261217101300_agrupa_avisos_de_seguranca.sql "$REAUT_PAPEIS" "$AVISO_PAPEIS" "$TRAVA_PAPEIS"; }

CONVITE_AJUSTADO="20261218100200_ajusta_leitura_do_convite_e_aceite.sql"
ACEITE_COM_LINK="20261218100600_exige_link_recente_no_aceite.sql"
# Tira as guardas da troca pendente e da origem da cópia vigente das duas
# funções do convite (o aceite vigente é o de 20261218100600 desde a
# 0.18.2); a sessão ativa, a conta ativa e o link recente ficam.
prova31() {
  local arquivo
  for arquivo in "$1/$CONVITE_AJUSTADO" "$1/$ACEITE_COM_LINK"; do
    sed -i -e '/^     and p.troca_de_senha_pendente$/d' \
           -e "s/^     and p.origem in ('convite', 'seed');$/  ;/" \
           -e "s/ and p.troca_de_senha_pendente and p.origem in ('convite', 'seed')$//" "$arquivo"
    ! grep -q 'troca_de_senha_pendente' "$arquivo" && grep -q 'privado.usuario_ativo()' "$arquivo" || return 1
  done
  grep -q "'invite', 'recovery'" "$1/$ACEITE_COM_LINK"
}
# Spec 0022: a cópia vigente da senha (sem o IP de quem chama) e a dos
# eventos de acesso. As Provas 32 e 34 removem também a da senha.
SENHA_SEM_IP="20261223100000_ignora_ip_de_quem_chama_na_senha.sql"
EVENTOS_SEM_IP="20261223100100_ignora_ip_de_quem_chama_nos_eventos_de_acesso.sql"
prova32() { remover "$1" 20261218100100_exige_aceite_na_senha_do_convite.sql 20261218100500_conclui_bootstrap_so_pela_origem_seed.sql "$SENHA_SEM_IP"; }
RESERVA_LIMITE="20261218100300_cria_reserva_atomica_do_limite.sql"
prova33() {
  local arquivo="$1/$RESERVA_LIMITE"
  sed -i '/pg_advisory_xact_lock/d' "$arquivo"
  ! grep -q 'pg_advisory_xact_lock' "$arquivo" && grep -q 'transaction_isolation' "$arquivo"
}

prova34() { remover "$1" 20261218100500_conclui_bootstrap_so_pela_origem_seed.sql "$SENHA_SEM_IP"; }
prova35() { remover "$1" "$ACEITE_COM_LINK"; }
prova36() { remover "$1" 20261218100700_confere_fator_novo_no_registro.sql "$AVISO_CADASTRO"; }
TETO_FATOR="20261218100800_registra_teto_e_desbloqueio_do_segundo_fator.sql"
prova37() {
  local arquivo
  for arquivo in "$1/$TETO_FATOR" "$1/$AVISO_BLOQUEIO" "$1/$AVISO_TETO_ADMINISTRACAO" "$1/$TETO_SEM_CHAVE"; do
    sed -i 's/^  if v_total < 50 then$/  if false then/' "$arquivo"
    ! grep -q 'v_total < 50' "$arquivo" && grep -q '^  if false then$' "$arquivo" || return 1
  done
  grep -q 'privado.exigir_administrador_aal2()' "$1/$TETO_FATOR"
}
# 0.19.2 (PEND-251): a cópia vigente do desbloqueio pelo administrador e do
# desbloqueio pelo operador.
DESBLOQUEIO_AVISADO="20261219100500_avisa_desbloqueio_do_segundo_fator.sql"
# Spec 0021: a migração 5 é a cópia vigente do desbloqueio pelo
# administrador (nunca a migração 4, onde a mesma linha é a guarda de
# redefinir_mfa_usuario).
REAUT_DESBLOQUEIO="20261220100400_exige_reautenticacao_no_desbloqueio.sql"
prova38() {
  local arquivo
  for arquivo in "$1/$TETO_FATOR" "$1/$DESBLOQUEIO_AVISADO" "$1/$REAUT_DESBLOQUEIO" "$1/$AVISO_DESBLOQUEIO"; do
    sed -i 's/^  v_uid uuid := privado.exigir_administrador_aal2();$/  v_uid uuid := (select auth.uid());/' "$arquivo"
    ! grep -q ':= privado.exigir_administrador_aal2()' "$arquivo" || return 1
  done
  grep -q 'v_total < 50' "$1/$TETO_FATOR" && grep -q 'segundo_fator_desbloqueado_pelo_administrador' "$1/$DESBLOQUEIO_AVISADO" \
    && grep -q '^  perform privado.exigir_reautenticacao();$' "$1/$REAUT_DESBLOQUEIO" \
    && grep -q '^  perform privado.exigir_reautenticacao();$' "$1/$AVISO_DESBLOQUEIO"
}

PROVISIONAMENTO="20261219100000_cria_provisionamento_do_primeiro_administrador.sql"
# 0.19.1 (R0020-06): a cópia vigente da função, com a guarda do isolamento.
PROVISIONAMENTO_RC="20261219100300_exige_read_committed_no_provisionamento.sql"
# Spec 0020: cada guarda de privado.provisionar_primeiro_administrador
# tirada das duas cópias (a de 20261219100000 e a vigente, de
# 20261219100300); o resto da função fica. sem_guarda ARQUIVOS... -- SED
# CONFERE_SUMIU CONFERE_FICOU.
sem_guarda() {
  local pasta="$1" expressao="$2" sumiu="$3" ficou="$4" arquivo
  shift 4
  for arquivo in "$@"; do
    sed -i "$expressao" "$pasta/$arquivo"
    ! grep -q "$sumiu" "$pasta/$arquivo" && grep -q "$ficou" "$pasta/$arquivo" || return 1
  done
}
prova39() {
  sem_guarda "$1" '/^  if not privado.conta_criada_pelo_seed(p_usuario) then$/,/^  end if;$/d' \
    'if not privado.conta_criada_pelo_seed' 'outros_administradores(p_usuario) > 0' "$PROVISIONAMENTO" "$PROVISIONAMENTO_RC"
}
prova40() {
  sem_guarda "$1" '/^  if privado.outros_administradores(p_usuario) > 0 then$/,/^  end if;$/d' \
    'outros_administradores(p_usuario) > 0' 'if not privado.conta_criada_pelo_seed' "$PROVISIONAMENTO" "$PROVISIONAMENTO_RC"
}
prova41() {
  sem_guarda "$1" '/^  if v_bootstrap is not null then$/,/^  end if;$/d' \
    'if v_bootstrap is not null' 'outros_administradores(p_usuario) > 0' "$PROVISIONAMENTO" "$PROVISIONAMENTO_RC"
}
prova42() {
  sem_guarda "$1" "/^    raise exception 'conta existente não é a do provisionamento'/d" \
    'conta existente não é a do provisionamento' "return 'ja_existia'" "$PROVISIONAMENTO" "$PROVISIONAMENTO_RC"
}

DESBLOQUEIO_OPERADOR="20261219100100_cria_desbloqueio_do_segundo_fator_pelo_operador.sql"
# 0.19.1 (R0020-12): a cópia vigente, que avisa a pessoa.
DESBLOQUEIO_AVISO="20261219100400_avisa_desbloqueio_pelo_operador.sql"
# PEND-150: o desbloqueio pelo operador sem a recusa com outro
# administrador ativo, nas duas cópias; o resto da função fica.
prova43() {
  sem_guarda "$1" '/^  if privado.outros_administradores(p_usuario) > 0 then$/,/^  end if;$/d' \
    'outros_administradores(p_usuario) > 0' 'char_length(v_referencia)' "$DESBLOQUEIO_OPERADOR" "$DESBLOQUEIO_AVISO" "$DESBLOQUEIO_AVISADO" \
    "$AVISO_DESBLOQUEIO"
}
# 0.19.1 (R0020-01, R0020-06, R0020-12).
prova44() { remover "$1" 20261219100200_marca_conta_do_seed_pelo_servidor.sql; }
prova45() { remover "$1" "$PROVISIONAMENTO_RC"; }
prova46() {
  sem_guarda "$1" '/^  if not exists (select 1$/,/^  end if;$/d' \
    'só para administrador ativo' 'outros_administradores(p_usuario) > 0' "$DESBLOQUEIO_OPERADOR" "$DESBLOQUEIO_AVISO" "$DESBLOQUEIO_AVISADO" \
    "$AVISO_DESBLOQUEIO"
}
prova47() { remover "$1" "$DESBLOQUEIO_AVISO" "$DESBLOQUEIO_AVISADO" "$REAUT_DESBLOQUEIO" "$AVISO_DESBLOQUEIO"; }
# 0.19.2 (PEND-252, PEND-254).
prova48() { remover "$1" "$DESBLOQUEIO_AVISADO" "$REAUT_DESBLOQUEIO" "$AVISO_DESBLOQUEIO"; }
prova49() {
  sem_guarda "$1" 's/ from public.instalacao i where i.id for update;$/ from public.instalacao i where i.id;/' \
    'where i.id for update' 'outros_administradores(p_usuario) > 0' "$PROVISIONAMENTO" "$PROVISIONAMENTO_RC"
}

# Spec 0021 (Provas 50 a 60) e a revisão do banco da 0.20.0 (Provas 61 a 63).
LEITURAS_ACESSO="20261220100000_cria_leituras_de_acesso_da_administracao.sql"
REAUTENTICACAO="20261220100100_cria_reautenticacao_e_relogio_dos_fatores.sql"
REAUT_CONTAS="20261220100300_exige_reautenticacao_nas_acoes_de_conta.sql"
GATILHOS_SEM_ESPERA="20261221100000_limita_espera_dos_gatilhos_do_auth.sql"
EVENTO_DO_AVISO="20261221100100_fixa_evento_do_aviso_de_texto_fixo.sql"
prova50() {
  local arquivo
  for arquivo in "$REAUT_PAPEIS" "$REAUT_CONTAS" "$REAUT_DESBLOQUEIO" "$AVISO_PAPEIS" "$AVISO_DESBLOQUEIO" "$TRAVA_PAPEIS" "$TRAVA_CONTAS"; do
    sed -i '/^ *perform privado.exigir_reautenticacao();$/d' "$1/$arquivo"
    ! grep -q 'perform privado.exigir_reautenticacao();' "$1/$arquivo" || return 1
  done
  grep -q 'privado.entrar_na_administracao(p_id_correlacao)' "$1/$REAUT_PAPEIS" \
    && grep -q 'privado.entrar_na_administracao(p_id_correlacao)' "$1/$AVISO_PAPEIS" \
    && grep -q 'privado.exigir_administrador_aal2()' "$1/$AVISO_DESBLOQUEIO" \
    && grep -q 'privado.exigir_administrador_aal2()' "$1/$REAUT_CONTAS" \
    && grep -q 'privado.entrar_na_administracao(p_id_correlacao)' "$1/$REAUT_CONTAS" \
    && grep -q 'privado.exigir_administrador_aal2()' "$1/$REAUT_DESBLOQUEIO" \
    && grep -q 'privado.entrar_na_administracao(p_id_correlacao)' "$1/$TRAVA_PAPEIS" \
    && grep -q 'privado.exigir_administrador_aal2()' "$1/$TRAVA_CONTAS" \
    && grep -q 'privado.entrar_na_administracao(p_id_correlacao)' "$1/$TRAVA_CONTAS"
}
prova51() {
  sem_guarda "$1" "s/^     or not privado.tem_papel('administrador') then$/     then/" \
    "tem_papel('administrador')" 'not privado.mfa_satisfeito()' "$LEITURAS_ACESSO"
}
prova52() {
  sem_guarda "$1" 's/ or not privado.mfa_satisfeito()$//' \
    'mfa_satisfeito' "or not privado.tem_papel('administrador') then" "$LEITURAS_ACESSO"
}
prova53() {
  local arquivo="$1/$REAUTENTICACAO"
  sed -i -e "/and privado.motivo_do_fator() = 'estabelecido'$/d" \
         -e "s/^  if privado.motivo_do_fator() <> 'estabelecido' then$/  if false then/" "$arquivo"
  ! grep -q "motivo_do_fator() = 'estabelecido'" "$arquivo" && ! grep -q "motivo_do_fator() <> 'estabelecido'" "$arquivo" \
    && grep -q '^  if false then$' "$arquivo"
}
prova54() {
  sem_guarda "$1" '/^     and privado.sessao_reautenticada()$/d' \
    'and privado.sessao_reautenticada()' 'create or replace function privado.sessao_reautenticada()' "$REAUTENTICACAO"
}
prova55() {
  local arquivo="$1/$REAUTENTICACAO"
  sed -i "s/^           privado\.relogio_dos_fatores(auth\.uid()),$/           now() - interval '30 days',/" "$arquivo"
  ! grep -q 'privado.relogio_dos_fatores(auth.uid())' "$arquivo" \
    && grep -q "^           now() - interval '30 days',$" "$arquivo" \
    && grep -q 'privado.relogio_dos_fatores((select auth.uid()))' "$arquivo"
}
prova56() {
  sem_guarda "$1" '/^create trigger trg_mfa_factors_registrar_mudanca /d' \
    'create trigger trg_mfa_factors_registrar_mudanca' 'create or replace function privado.registrar_mudanca_de_fatores()' \
    "$REAUTENTICACAO"
}
prova57() {
  local arquivo="$1/$REAUTENTICACAO"
  sed -i "s/^  select privado.reautenticacao_recente_em(auth.jwt() -> 'amr', now())$/  select true/" "$arquivo"
  ! grep -q "reautenticacao_recente_em(auth.jwt() -> 'amr', now())" "$arquivo" && grep -q '^  select true$' "$arquivo" \
    && grep -q 'create or replace function privado.reautenticacao_recente_em(p_amr jsonb' "$arquivo"
}
prova58() {
  sem_guarda "$1" '/^create trigger trg_auth_users_registrar_troca_de_senha /d' \
    'create trigger trg_auth_users_registrar_troca_de_senha' 'create or replace function privado.registrar_troca_de_senha()' \
    "$REAUTENTICACAO"
}
# A trava que espera nas duas cópias das funções de gatilho: na migração 2
# sobram as quatro tentativas do tique; na 0.20.1, nenhuma.
prova59() {
  local arquivo restantes
  for arquivo in "$REAUTENTICACAO" "$GATILHOS_SEM_ESPERA"; do
    sed -i 's/^    v_trava := pg_try_advisory_xact_lock(21021, hashtext(v_usuario::text));$/    perform pg_advisory_xact_lock(21021, hashtext(v_usuario::text)); v_trava := true;/' "$1/$arquivo"
    restantes=0
    [ "$arquivo" = "$REAUTENTICACAO" ] && restantes=4
    ! grep -q 'v_trava := pg_try_advisory_xact_lock' "$1/$arquivo" \
      && [ "$(grep -c '^    perform pg_advisory_xact_lock(21021, hashtext(v_usuario::text)); v_trava := true;$' "$1/$arquivo")" -eq 2 ] \
      && [ "$(grep -c 'pg_try_advisory_xact_lock(21021' "$1/$arquivo")" -eq "$restantes" ] || return 1
  done
  grep -q "set lock_timeout = '200ms'" "$1/$GATILHOS_SEM_ESPERA"
}
# A janela lida da fila nas duas cópias do aviso.
prova60() {
  local arquivo
  for arquivo in "$REAUTENTICACAO" "$EVENTO_DO_AVISO"; do
    sed -i "s/^  v_ultimo := privado.ultimo_email_de_aviso(p_afetado, p_aviso);$/  v_ultimo := (select max(f.criado_em) from public.fila_envios f where f.canal = 'email' and f.detalhes ->> 'pessoa_afetada' = p_afetado::text and f.detalhes ->> 'aviso' = p_aviso);/" "$1/$arquivo"
    ! grep -q 'v_ultimo := privado.ultimo_email_de_aviso' "$1/$arquivo" \
      && grep -q '^  v_ultimo := (select max(f.criado_em) from public.fila_envios f ' "$1/$arquivo" || return 1
  done
  grep -q 'create or replace function privado.ultimo_email_de_aviso(p_afetado uuid, p_aviso text)' "$1/$REAUTENTICACAO"
}
prova61() { remover "$1" "$GATILHOS_SEM_ESPERA"; }
prova62() { remover "$1" "$EVENTO_DO_AVISO"; }
# A sabotagem I da revisão na carga inicial (o bloco que a TAD17 roda de novo).
prova63() {
  local arquivo="$1/$REAUTENTICACAO"
  sed -i "s/^    values (r.user_id, privado.impressao_dos_fatores(r.user_id), r.mudou, r.mudou)$/    values (r.user_id, 'impressao-invalida', now(), null)/" "$arquivo"
  ! grep -q 'privado.impressao_dos_fatores(r.user_id), r.mudou, r.mudou' "$arquivo" \
    && grep -q "^    values (r.user_id, 'impressao-invalida', now(), null)$" "$arquivo" \
    && grep -q '^do \$carga\$$' "$arquivo"
}

# 0.20.3 (PEND-296, PEND-263, PEND-285): os chamadores de volta às funções
# antigas (Prova 64), a janela lida da fila (65) e nenhuma janela (66).
prova64() { remover "$1" "$AVISO_CADASTRO" "$AVISO_BLOQUEIO" "$AVISO_PAPEIS" "$AVISO_DESBLOQUEIO" "$AVISO_TETO_ADMINISTRACAO" "$TETO_SEM_CHAVE" "$TRAVA_PAPEIS"; }
prova65() {
  local arquivo
  for arquivo in "$1/$AVISO_POR_TIPO" "$1/$AVISO_POR_TIPO_ADMINISTRACAO"; do
    sed -i "s/^       where j.ultimo_email_em <= now() - interval '10 minutes'$/       where not exists (select 1 from public.fila_envios g where g.canal = 'email' and g.destinatario_id = r.id and g.detalhes ->> 'pessoa_afetada' = p_afetado::text and g.detalhes ->> 'aviso' = v_tipo and g.estado not in ('suprimida', 'descartado') and g.criado_em > now() - interval '10 minutes')/" "$arquivo"
    ! grep -q 'where j.ultimo_email_em <= now()' "$arquivo" && grep -q '^       where not exists (select 1 from public.fila_envios g ' "$arquivo" || return 1
  done
}
prova66() {
  local arquivo
  for arquivo in "$1/$AVISO_POR_TIPO" "$1/$AVISO_POR_TIPO_ADMINISTRACAO"; do
    sed -i "s/^       where j.ultimo_email_em <= now() - interval '10 minutes'$/       where true/" "$arquivo"
    ! grep -q 'where j.ultimo_email_em <= now()' "$arquivo" && grep -q '^       where true$' "$arquivo" || return 1
  done
}

# 0.20.3 (PEND-308): a leitura do modo de cadastro sem a guarda do papel
# (Prova 67) e sem a do MFA (68).
MODO_DE_CADASTRO="20261222100500_cria_leitura_do_modo_de_cadastro.sql"
prova67() {
  sem_guarda "$1" "s/^     or not privado.tem_papel('administrador') then$/     then/" \
    "tem_papel('administrador')" 'or not privado.mfa_satisfeito()' "$MODO_DE_CADASTRO"
}
prova68() {
  sem_guarda "$1" '/^     or not privado.mfa_satisfeito()$/d' \
    'mfa_satisfeito' "or not privado.tem_papel('administrador') then" "$MODO_DE_CADASTRO"
}
prova69() {
  sed -i '/^revoke execute on function privado.avisar_desbloqueio_do_segundo_fator(uuid, text, text)$/{s/^revoke/grant/;n;s/^  from public, anon, authenticated, service_role;$/  to public;/}' \
    "$1/$DESBLOQUEIO_AVISADO"
  grep -q '^grant execute on function privado.avisar_desbloqueio_do_segundo_fator(uuid, text, text)$' "$1/$DESBLOQUEIO_AVISADO" \
    && ! grep -q 'revoke execute on function privado.avisar_desbloqueio_do_segundo_fator' "$1/$DESBLOQUEIO_AVISADO" \
    && grep -q '^  to public;$' "$1/$DESBLOQUEIO_AVISADO"
}

# Revisão da 0.20.3 (docs/09-seguranca/revisao-0.20.3.md): a vez do aviso
# por tipo decidida antes de gravar a janela, em dois comandos (Prova 70, a
# sabotagem C da revisão), e uma função nova que chama a função antiga do
# aviso (Prova 71, uma migração a mais, depois de todas).
prova70() {
  local arquivo
  for arquivo in "$1/$AVISO_POR_TIPO" "$1/$AVISO_POR_TIPO_ADMINISTRACAO"; do
    sed -i -e "s/^    v_vez := null;$/    v_vez := not exists (select 1 from privado.janelas_de_aviso j where j.destinatario_id = r.id and j.afetado_id = p_afetado and j.aviso = v_tipo and j.ultimo_email_em > now() - interval '10 minutes'); if v_vez then/" \
      -e "/^       where j.ultimo_email_em <= now() - interval '10 minutes'$/d" \
      -e 's/^    returning true into v_vez;$/    ; end if;/' "$arquivo"
    ! grep -q 'where j.ultimo_email_em <= now()' "$arquivo" && ! grep -q 'returning true into v_vez' "$arquivo" \
      && grep -q '^    v_vez := not exists (select 1 from privado.janelas_de_aviso j ' "$arquivo" \
      && grep -q '^    ; end if;$' "$arquivo" || return 1
  done
}
prova71() {
  cat >"$1/29991231235959_sabotagem_chama_aviso_antigo.sql" <<'SQL'
create or replace function privado.sabotagem_chama_aviso_antigo(p_afetado uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
begin
  return privado.avisar_seguranca_da_conta(p_afetado, array[p_afetado], 'título', 'texto');
end;
$$;
revoke execute on function privado.sabotagem_chama_aviso_antigo(uuid) from public, anon, authenticated, service_role;
SQL
  [ -f "$1/29991231235959_sabotagem_chama_aviso_antigo.sql" ]
}

# Revisão da 0.20.4 (docs/09-seguranca/revisao-0.20.4.md, PEND-335 e
# PEND-337): a consulta da leitura sob RLS com bool_and no lugar do bool_or
# da linha do sujeito, numa cópia do script de conferência (Prova 72, a
# sabotagem C1 da revisão), e o EXECUTE de privado.cortar_sessoes(uuid) para
# authenticated numa migração a mais, depois de todas (Prova 73, a
# sabotagem E).
prova72() {
  local arquivo="$1/$CONFERENCIA_COPIA"
  cp "$RAIZ/scripts/provisionar/conferir-instalacao.ts" "$arquivo"
  sed -i 's/^             coalesce(bool_or(pg_catalog.row_security_active(c.oid)), false) as sujeito$/             coalesce(bool_and(pg_catalog.row_security_active(c.oid)), false) as sujeito/' "$arquivo"
  ! grep -q 'bool_or(pg_catalog.row_security_active' "$arquivo" \
    && [ "$(grep -c 'bool_and(pg_catalog.row_security_active(c.oid))' "$arquivo")" -eq 1 ] \
    && [ "$(diff "$RAIZ/scripts/provisionar/conferir-instalacao.ts" "$arquivo" | grep -c '^[<>]')" -eq 2 ]
}
prova73() {
  cat >"$1/29991231235959_sabotagem_cortar_sessoes_para_a_sessao.sql" <<'SQL'
grant execute on function privado.cortar_sessoes(uuid) to authenticated;
SQL
  [ -f "$1/29991231235959_sabotagem_cortar_sessoes_para_a_sessao.sql" ]
}

# Revisão da 0.20.7 (docs/09-seguranca/revisao-0.20.7.md, PEND-349): as
# duas chamadoras da sabotagem S7, cada uma numa migração a mais, depois de
# todas (Provas 74 e 75); uma invoker de privado de fora da lista concedida
# à sessão (Prova 76); e privado.usuario_ativo sem a conta ativa (Prova 77,
# a sabotagem S6, PEND-331), pela linha da cópia vigente em 20261211100200.
# Desde a spec 0028 (entrega B), a Prova 77 espera também a ARA17 (a conta
# desativada nas funções da central e do RITM).
prova74() {
  cat >"$1/29991231235959_sabotagem_chama_aviso_antigo_begin_atomic.sql" <<'SQL'
create or replace function privado.sabotagem_chama_aviso_antigo(p_afetado uuid) returns integer
language sql security definer set search_path = ''
begin atomic
  select privado.avisar_seguranca_da_conta(p_afetado, array[p_afetado], 'título', 'texto');
end;
revoke execute on function privado.sabotagem_chama_aviso_antigo(uuid) from public, anon, authenticated, service_role;
SQL
  grep -q '^begin atomic$' "$1/29991231235959_sabotagem_chama_aviso_antigo_begin_atomic.sql"
}
prova75() {
  cat >"$1/29991231235959_sabotagem_chama_aviso_antigo_entre_aspas.sql" <<'SQL'
create or replace function privado.sabotagem_chama_aviso_antigo(p_afetado uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
begin
  return "privado"."avisar_seguranca_da_conta"(p_afetado, array[p_afetado], 'título', 'texto');
end;
$$;
revoke execute on function privado.sabotagem_chama_aviso_antigo(uuid) from public, anon, authenticated, service_role;
SQL
  grep -q '"privado"."avisar_seguranca_da_conta"(' "$1/29991231235959_sabotagem_chama_aviso_antigo_entre_aspas.sql"
}
# Revisão da 0.20.10 (PEND-352, R0210-03): a chamadora da sabotagem SB1, em
# plpgsql com um comentário entre o nome e o parêntese, numa migração a mais
# (Prova 78).
prova78() {
  cat >"$1/29991231235959_sabotagem_chama_aviso_antigo_com_comentario.sql" <<'SQL'
create or replace function privado.sabotagem_chama_aviso_antigo(p_afetado uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
begin
  return privado.avisar_seguranca_da_conta /* comentário */ (p_afetado, array[p_afetado], 'título', 'texto');
end;
$$;
revoke execute on function privado.sabotagem_chama_aviso_antigo(uuid) from public, anon, authenticated, service_role;
SQL
  grep -q 'privado.avisar_seguranca_da_conta /\* comentário \*/ (' "$1/29991231235959_sabotagem_chama_aviso_antigo_com_comentario.sql"
}
# Spec 0022 (RF-J17, R0210c-08): a SB1 e a SB2 da revisão da 0.21.0. A
# Prova 92 chama o aviso antigo com um `-- /*` de linha antes do parêntese
# e o `*/` adiante (a limpeza antiga, bloco antes de linha, comia a
# chamada); a 93, pelo nome em identificador Unicode (`U&"..."`), que não
# casa com o texto.
prova92() {
  cat >"$1/29991231235959_sabotagem_chama_aviso_antigo_linha_e_bloco.sql" <<'SQL'
create or replace function privado.sabotagem_chama_aviso_antigo(p_afetado uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
begin
  return privado.avisar_seguranca_da_conta -- /*
    (p_afetado, array[p_afetado], 'título', 'texto'); -- */
end;
$$;
revoke execute on function privado.sabotagem_chama_aviso_antigo(uuid) from public, anon, authenticated, service_role;
SQL
  grep -q 'privado.avisar_seguranca_da_conta -- /\*$' "$1/29991231235959_sabotagem_chama_aviso_antigo_linha_e_bloco.sql"
}
prova93() {
  cat >"$1/29991231235959_sabotagem_chama_aviso_antigo_unicode.sql" <<'SQL'
create or replace function privado.sabotagem_chama_aviso_antigo(p_afetado uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
begin
  return privado.U&"avisar\005Fseguranca_da_conta"(p_afetado, array[p_afetado], 'título', 'texto');
end;
$$;
revoke execute on function privado.sabotagem_chama_aviso_antigo(uuid) from public, anon, authenticated, service_role;
SQL
  grep -q 'U&"avisar' "$1/29991231235959_sabotagem_chama_aviso_antigo_unicode.sql"
}
# Spec 0022 (PEND-219): sem a cópia da senha (Prova 79) e sem a dos
# eventos de acesso (Prova 80).
prova79() { remover "$1" "$SENHA_SEM_IP"; }
prova80() { remover "$1" "$EVENTOS_SEM_IP"; }
prova76() {
  cat >"$1/29991231235959_sabotagem_invoker_para_a_sessao.sql" <<'SQL'
grant execute on function privado.ip_reservado(inet) to authenticated;
SQL
  [ -f "$1/29991231235959_sabotagem_invoker_para_a_sessao.sql" ]
}
CORTE_DE_SESSOES="20261211100200_corta_sessoes_encerradas.sql"
prova77() {
  local arquivo="$1/$CORTE_DE_SESSOES"
  sed -i 's/^    where p.id = (select auth.uid()) and p.ativo and p.anonimizado_em is null$/    where p.id = (select auth.uid()) and p.anonimizado_em is null/' "$arquivo"
  ! grep -q 'and p.ativo and' "$arquivo" \
    && grep -q '^    where p.id = (select auth.uid()) and p.anonimizado_em is null$' "$arquivo"
}

# Triagem das pendências do segundo fator e dos papéis (Provas 85 a 89).
# 85 (PEND-151, N7 da reconferência da 0.18.2): a recusa do desbloqueio da
# própria conta trocada por um if falso nas quatro cópias de
# public.desbloquear_segundo_fator_usuario (as mesmas da Prova 38).
prova85() {
  local arquivo
  for arquivo in "$1/$TETO_FATOR" "$1/$DESBLOQUEIO_AVISADO" "$1/$REAUT_DESBLOQUEIO" "$1/$AVISO_DESBLOQUEIO"; do
    sed -i 's/^  if p_usuario = v_uid then$/  if false then/' "$arquivo"
    ! grep -q 'p_usuario = v_uid' "$arquivo" && grep -q ':= privado.exigir_administrador_aal2()' "$arquivo" || return 1
  done
  grep -q '^  perform privado.exigir_reautenticacao();$' "$1/$REAUT_DESBLOQUEIO" \
    && grep -q '^  perform privado.exigir_reautenticacao();$' "$1/$AVISO_DESBLOQUEIO"
}
# 86 (PEND-232): a cópia vigente de registrar_teto_do_segundo_fator sem a
# chamada do aviso à administração; o aviso à pessoa fica.
prova86() {
  local arquivo
  for arquivo in "$1/$AVISO_TETO_ADMINISTRACAO" "$1/$TETO_SEM_CHAVE"; do
    sed -i "/^  perform privado.avisar_seguranca_por_tipo(v_uid, 'segundo_fator_bloqueado_na_administracao');$/d" "$arquivo"
    ! grep -q "'segundo_fator_bloqueado_na_administracao'" "$arquivo" \
      && grep -q "^  perform privado.avisar_seguranca_por_tipo(v_uid, 'segundo_fator_bloqueado');$" "$arquivo" || return 1
  done
}
# 87 e 88 (PEND-283): a troca de papéis conferida sem a comparação com os
# esperados (87) e sem a trava da linha do perfil (88).
PAPEIS_CONFERIDOS="20261223200200_cria_troca_de_papeis_conferida.sql"
prova87() {
  local arquivo
  for arquivo in "$1/$PAPEIS_CONFERIDOS" "$1/$TRAVA_CONFERIDOS"; do
    sed -i 's/^  if v_atuais is distinct from v_esperados then$/  if false then/' "$arquivo"
    ! grep -q 'v_atuais is distinct from v_esperados' "$arquivo" && grep -q '^  perform privado.perfil_para_gravar(p_usuario);$' "$arquivo" || return 1
  done
}
prova88() {
  local arquivo
  for arquivo in "$1/$PAPEIS_CONFERIDOS" "$1/$TRAVA_CONFERIDOS"; do
    sed -i '/^  perform privado.perfil_para_gravar(p_usuario);$/d' "$arquivo"
    ! grep -q '^  perform privado.perfil_para_gravar' "$arquivo" && grep -q '^  if v_atuais is distinct from v_esperados then$' "$arquivo" || return 1
  done
}
# 89 (PEND-283): sem a guarda da administração antes da comparação, quem não
# administra recebe o 40001 e aprende os papéis de alguém; a trava e a
# comparação ficam.
prova89() {
  local arquivo
  for arquivo in "$1/$PAPEIS_CONFERIDOS" "$1/$TRAVA_CONFERIDOS"; do
    sed -i '/^  perform privado.entrar_na_administracao(p_id_correlacao);$/d' "$arquivo"
    ! grep -q '^  perform privado.entrar_na_administracao' "$arquivo" \
      && grep -q '^  perform privado.perfil_para_gravar(p_usuario);$' "$arquivo" \
      && grep -q '^  if v_atuais is distinct from v_esperados then$' "$arquivo" || return 1
  done
}

# PEND-353 (spec 0021, emenda da PEND-353; revisão da 0.21.0, R0210c-09):
# as duas travas de volta ao modo exclusivo, cada uma na própria cópia
# vigente. 90: privado.perfil_para_gravar (a troca de papéis espera o
# `for key share` de quem a outra transação avisou ou registrou como
# concedente: TAD22b a TAD22d; a TAD22a passa em série pela trava dos
# administradores desde a PEND-358; desde a PEND-361, também a TAD23t: a
# reativação espera o `for key share` que segura a retenção e cai no
# lock_timeout, a conta fica desativada, e a retenção também cai nela no
# lock_timeout e a conta como falha); 91: o teto
# (TAD22c a TAD22e).
prova90() {
  local arquivo="$1/$PERFIL_SEM_CHAVE"
  sed -i 's/^  select \* into v from public.perfis p where p.id = p_usuario for no key update;$/  select * into v from public.perfis p where p.id = p_usuario for update;/' "$arquivo"
  ! grep -q 'p_usuario for no key update;$' "$arquivo" && grep -q '^  select \* into v from public.perfis p where p.id = p_usuario for update;$' "$arquivo"
}
prova91() {
  local arquivo="$1/$TETO_SEM_CHAVE"
  sed -i 's/^  perform 1 from public.perfis p where p.id = v_uid for no key update;$/  perform 1 from public.perfis p where p.id = v_uid for update;/' "$arquivo"
  ! grep -q 'v_uid for no key update;$' "$arquivo" && grep -q '^  perform 1 from public.perfis p where p.id = v_uid for update;$' "$arquivo"
}

# PEND-358 e PEND-359 (spec 0021, emenda da PEND-358; spec 0022, RF-J18;
# revisão da 0.21.2, R0212-01, R0212-02, R0212-03 e R0212-07).
# 94: as RPCs sem a trava dos administradores no começo (toda linha
# `perform privado.travar_se_administrador(...)` das três cópias): a segunda
# chamada não espera, o gatilho dela acha a trava com a primeira e recusa
# com 55P03 em vez de reler a guarda, e a anonimização parada da TAD23i cai
# (o gatilho da troca toma a trava antes dela).
prova94() {
  local arquivo
  for arquivo in "$1/$TRAVA_PAPEIS" "$1/$TRAVA_CONFERIDOS" "$1/$TRAVA_CONTAS"; do
    sed -i '/^ *perform privado.travar_se_administrador(/d' "$arquivo"
    ! grep -q '^ *perform privado.travar_se_administrador(' "$arquivo" || return 1
  done
  grep -q '^  v_uid := privado.entrar_na_administracao(p_id_correlacao);$' "$1/$TRAVA_PAPEIS" \
    && grep -q '^  perform privado.entrar_na_administracao(p_id_correlacao);$' "$1/$TRAVA_CONFERIDOS" \
    && grep -q '^  v_uid := privado.exigir_administrador_aal2();$' "$1/$TRAVA_CONTAS"
}
# 95: o gatilho sem a tentativa da trava (o if vira falso): o SQL direto do
# dono e a RPC contam cada um no próprio instantâneo.
prova95() {
  local arquivo="$1/$TRAVA_ADMINISTRADORES"
  sed -i 's/^  if not pg_try_advisory_xact_lock(21212, 1) then$/  if false then/' "$arquivo"
  ! grep -q 'pg_try_advisory_xact_lock' "$arquivo" && grep -q '^  if privado.administradores_ativos() = 0 then$' "$arquivo"
}
# 96: o gatilho sem a conferência do isolamento.
prova96() {
  local arquivo="$1/$TRAVA_ADMINISTRADORES"
  sed -i "s/^  if current_setting('transaction_isolation') <> 'read committed' then$/  if false then/" "$arquivo"
  ! grep -q "transaction_isolation" "$arquivo" && grep -q '^  if not pg_try_advisory_xact_lock(21212, 1) then$' "$arquivo"
}
# 97: sem o descarte do aviso no app para o perfil anonimizado.
prova97() { remover "$1" "$AVISO_A_ANONIMIZADO"; }
# 98: o teto sem a trava da linha da pessoa.
prova98() {
  local arquivo="$1/$TETO_SEM_CHAVE"
  sed -i '/^  perform 1 from public.perfis p where p.id = v_uid for no key update;$/d' "$arquivo"
  ! grep -q 'where p.id = v_uid for' "$arquivo" && grep -q "acao = 'segundo_fator_bloqueado'" "$arquivo"
}
# 99 e 100: a chamadora da Prova 71 atrás de um literal `$q$'$q$` e de um
# comentário de linha (a SB-A) e atrás de um `$q$--$q$` na mesma linha (a
# SB-A2).
prova99() {
  cat >"$1/29991231235959_sabotagem_chama_aviso_antigo_dolar_apostrofo.sql" <<'SQL'
create or replace function privado.sabotagem_chama_aviso_antigo(p_afetado uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v text := $q$'$q$;
begin
  return privado.avisar_seguranca_da_conta -- x
    (p_afetado, array[p_afetado], 'título', 'texto');
end;
$$;
revoke execute on function privado.sabotagem_chama_aviso_antigo(uuid) from public, anon, authenticated, service_role;
SQL
  grep -q "v text := \$q\$'\$q\$;" "$1/29991231235959_sabotagem_chama_aviso_antigo_dolar_apostrofo.sql"
}
prova100() {
  cat >"$1/29991231235959_sabotagem_chama_aviso_antigo_dolar_comentario.sql" <<'SQL'
create or replace function privado.sabotagem_chama_aviso_antigo(p_afetado uuid) returns integer
language plpgsql security definer set search_path = ''
as $$
declare
  v text;
begin
  v := $q$--$q$; return privado.avisar_seguranca_da_conta /* c */ (p_afetado, array[p_afetado], 'título', 'texto');
end;
$$;
revoke execute on function privado.sabotagem_chama_aviso_antigo(uuid) from public, anon, authenticated, service_role;
SQL
  grep -q 'v := \$q\$--\$q\$; return privado.avisar_seguranca_da_conta' "$1/29991231235959_sabotagem_chama_aviso_antigo_dolar_comentario.sql"
}


# PEND-361 e PEND-362 (spec 0021, nota da revisão da 0.21.3 na emenda da
# PEND-358; R0213-01 e R0213-02).
RETENCAO_RELIDA="20261226100000_rele_titular_na_retencao.sql"
# 101: o gatilho do último administrador sem a mudança (a): a remoção do
# papel conta o administrador de qualquer perfil existente, também do já
# desativado. A retenção de um administrador desativado toma a tentativa da
# trava e, com a trava ocupada, falha nesse titular (TAD23s).
prova101() {
  local arquivo="$1/$TRAVA_ADMINISTRADORES"
  sed -i 's/^                   where p.id = old.usuario_id and p.ativo and p.anonimizado_em is null);$/                   where p.id = old.usuario_id);/' "$arquivo"
  ! grep -q 'old.usuario_id and p.ativo' "$arquivo" && grep -q '^                   where p.id = old.usuario_id);$' "$arquivo"
}
# 102: a retenção sem a releitura do titular sob trava (a linha vira um
# perform que sempre acha): a conta reativada enquanto a retenção esperava
# a linha sai anonimizada (TAD23t).
prova102() {
  local arquivo="$1/$RETENCAO_RELIDA"
  sed -i 's/^      perform 1 from public.perfis p where p.id = r.id and not p.ativo and p.anonimizado_em is null and p.desativado_em < v_corte and p.lote_demo_id is null for update;$/      perform 1;/' "$arquivo"
  ! grep -q 'p.id = r.id and not p.ativo' "$arquivo" && grep -q '^      perform 1;$' "$arquivo"
}
# 103: a retenção sem o bloco de exceção por titular (só pega divisão por
# zero): a falha de um titular derruba a execução inteira (TAD23u).
prova103() {
  local arquivo="$1/$RETENCAO_RELIDA"
  sed -i 's/^    exception when others then$/    exception when division_by_zero then/' "$arquivo"
  ! grep -q '^    exception when others then$' "$arquivo" && grep -q '^    exception when division_by_zero then$' "$arquivo"
}
# Provas 104 a 106 e 115 a 123 (spec 0023, console do atendimento; a 107 a
# 114 são da spec 0025). Cada uma tira ou troca uma linha de forma fixa das
# duas migrações do console e espera as ATD que provam a barreira.
LEITURAS_DO_ATENDIMENTO="20261226200000_cria_leituras_do_atendimento.sql"
ASSUMIR_E_CLASSIFICAR="20261226200100_cria_assumir_e_classificar.sql"
CATEGORIA_SENSIVEL="20261226200200_protege_categoria_sensivel.sql"
# 104 e 105: a fila e a linha do tempo como security definer: a leitura
# ignora a RLS de quem chama (o perfil de demonstração isolado vê o grupo, o
# solicitante lê a nota privada) e a ATD09 acusa o modo.
leitura_definer() {
  local arquivo="$1/$LEITURAS_DO_ATENDIMENTO" nome="$2"
  sed -i "s/^language plpgsql stable security invoker set search_path = '' -- $nome\$/language plpgsql stable security definer set search_path = '' -- $nome/" "$arquivo"
  grep -q "^language plpgsql stable security definer set search_path = '' -- $nome\$" "$arquivo"
}
prova104() { leitura_definer "$1" ler_fila_do_atendimento; }
prova105() { leitura_definer "$1" ler_atividade_do_registro; }
# 106: a fila sem a lista fechada da ordem: a ordem desconhecida cai no
# padrão em vez de 22023.
prova106() {
  local arquivo="$1/$LEITURAS_DO_ATENDIMENTO"
  sed -i "s/^  if p_ordem is null or p_ordem not in ('prazo', 'prioridade', 'numero', 'atualizado', 'estado') then\$/  if false then/" "$arquivo"
  ! grep -q "p_ordem not in" "$arquivo"
}
# 115: o assumir sem o for update: a segunda conexão lê a linha sem esperar
# e grava por cima da primeira.
prova115() {
  local arquivo="$1/$ASSUMIR_E_CLASSIFICAR"
  sed -i 's/^   where t.id = p_tarefa_id for update; -- assumir_registro$/   where t.id = p_tarefa_id; -- assumir_registro/' "$arquivo"
  grep -q '^   where t.id = p_tarefa_id; -- assumir_registro$' "$arquivo"
}
# 116: o assumir sem a conferência do responsável: a segunda grava por cima.
prova116() {
  local arquivo="$1/$ASSUMIR_E_CLASSIFICAR"
  sed -i 's/^  if v.responsavel_id is not null then -- assumir_registro$/  if false then -- assumir_registro/' "$arquivo"
  ! grep -q 'if v.responsavel_id is not null' "$arquivo"
}
# 117: o assumir sem pessoa_no_grupo: o membro do grupo pai assume.
prova117() {
  local arquivo="$1/$ASSUMIR_E_CLASSIFICAR"
  sed -i 's/^  if not privado.pessoa_no_grupo(v.grupo_atribuido_id, auth.uid()) then$/  if false then/' "$arquivo"
  ! grep -q 'pessoa_no_grupo(v.grupo_atribuido_id, auth.uid()) then' "$arquivo"
}
# 118: classificar sem a conferência da versão.
prova118() {
  local arquivo="$1/$ASSUMIR_E_CLASSIFICAR"
  sed -i 's/^  if v.versao <> p_versao then -- classificar_registro$/  if false then -- classificar_registro/' "$arquivo"
  ! grep -q 'v.versao <> p_versao' "$arquivo"
}
# 119: classificar sem a recusa da categoria sensível. Tira também o gatilho
# da revisão da 0.24.0, que segura o mesmo update na tabela.
prova119() {
  local arquivo="$1/$ASSUMIR_E_CLASSIFICAR"
  remover "$1" "$CATEGORIA_SENSIVEL" || return 1
  sed -i 's/^    if v_categoria.sensivel then$/    if false then/' "$arquivo"
  ! grep -q 'v_categoria.sensivel' "$arquivo"
}
# 120: o registro sem o corte de quem não lê o interno.
prova120() {
  local arquivo="$1/$LEITURAS_DO_ATENDIMENTO"
  sed -i 's/^  if not privado.pode_ler_interno(v_id) then$/  if false then/' "$arquivo"
  ! grep -q 'pode_ler_interno(v_id) then' "$arquivo"
}
# 121: a linha do tempo com o corpo da nota excluída ou oculta.
prova121() {
  local arquivo="$1/$LEITURAS_DO_ATENDIMENTO"
  sed -i 's/^             case when n.excluida_em is null and n.oculta_em is null then n.corpo end as corpo,$/             n.corpo as corpo,/' "$arquivo"
  ! grep -q 'then n.corpo end as corpo' "$arquivo" && [ "$(grep -c '^             n.corpo as corpo,$' "$arquivo")" -eq 2 ]
}
# 122: a fila de um grupo sem a conferência de membro.
prova122() {
  local arquivo="$1/$LEITURAS_DO_ATENDIMENTO"
  sed -i "s/^  if p_fila = 'grupo' and not (p_grupo_id = any (privado.meus_grupos())) then\$/  if false then/" "$arquivo"
  ! grep -q 'any (privado.meus_grupos())) then' "$arquivo"
}
# 123: as quatro leituras sem a guarda da primeira linha.
prova123() {
  local arquivo="$1/$LEITURAS_DO_ATENDIMENTO"
  sed -i 's/^  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then$/  if false then/' "$arquivo"
  ! grep -q 'not privado.eh_atendente() then' "$arquivo" && [ "$(grep -c '^  if false then$' "$arquivo")" -eq 4 ]
}

# Spec 0026 (Emenda do G1, C6): Provas 140 a 169 (a 316 e a 317, da revisão,
# estão junto das da busca: sensível e delegada, vínculo no Histórico). Cada uma sabota uma
# linha de forma fixa (ou remove uma migração) e espera exatamente as
# verificações AMU da tabela "Provas depois da emenda" da spec.
MU_LEITURAS="20261228100000_cria_leituras_de_mudanca_do_atendimento.sql"
MU_REGISTRO="20261228100100_cria_registro_completo_de_mudanca.sql"
MU_POLITICAS="20261228100200_restringe_leitura_de_mudancas_e_problemas.sql"
MU_COPIAS="20261228100300_filtra_conflitos_e_calendario_de_mudancas.sql"
MU_LOTE="20261228100400_isola_conflitos_por_lote.sql"
MU_SALVAR="20261228100500_filtra_conflitos_de_salvar_e_contexto.sql"
# Cópia vigente de public.ler_historico_de_mudanca (R0290-05): as provas do
# Histórico alcançam esta.
MU_HISTORICO="20270102100200_omite_vinculo_invisivel_no_historico_da_mudanca.sql"
MU_GUARDA='  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then'
# 140: a leitura da CHG vira security definer (a RLS da pessoa deixa de valer).
prova140() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i 's/^security invoker$/security definer/' "$arquivo"
  ! grep -q '^security invoker$' "$arquivo"
}
# 141: a leitura sem o corte por pode_ler_interno.
prova141() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i 's/^  v_interno := privado.pode_ler_interno(t.id);$/  v_interno := true;/' "$arquivo"
  grep -q '^  v_interno := true;$' "$arquivo"
}
# 142: a visão do aprovador sem a conferência da aprovação.
prova142() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i 's/^    v_aprova := privado.aprova_a_mudanca(t.id);$/    v_aprova := true;/' "$arquivo"
  grep -q '^    v_aprova := true;$' "$arquivo"
}
# 143: a linha da guarda (com o raise e o end if) some das quatro leituras.
prova143() {
  local arquivo="$1/$MU_LEITURAS" historico="$1/$MU_HISTORICO"
  [ "$(grep -cxF "$MU_GUARDA" "$arquivo")" -eq 4 ] || return 1
  [ "$(grep -cxF "$MU_GUARDA" "$historico")" -eq 1 ] || return 1
  awk -v g="$MU_GUARDA" '$0 == g { pular = 3 } pular > 0 { pular--; next } { print }' "$historico" >"$historico.novo" \
    && mv "$historico.novo" "$historico"
  ! grep -qxF "$MU_GUARDA" "$historico" || return 1
  awk -v g="$MU_GUARDA" '$0 == g { pular = 3 } pular > 0 { pular--; next } { print }' "$arquivo" >"$arquivo.novo" \
    && mv "$arquivo.novo" "$arquivo"
  ! grep -qxF "$MU_GUARDA" "$arquivo" && ! grep -q "using errcode = '42501';\n  end if;\n  select x.id, x.numero" "$arquivo"
}
# 144: a conferência sem pode_ver_tarefa no detalhe.
prova144() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i 's/^       and privado.pode_ver_tarefa(v.id) and (not privado.perfil_demo_isolado()/       and (not privado.perfil_demo_isolado()/' "$arquivo"
  ! grep -q 'pode_ver_tarefa(v.id)' "$arquivo"
}
# 145: a conferência sem a guarda de p_mudanca_id.
prova145() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i '/^  if p_mudanca_id is not null and not privado.pode_ler_interno(p_mudanca_id) then$/,+2d' "$arquivo"
  ! grep -q 'not privado.pode_ler_interno(p_mudanca_id)' "$arquivo"
}
# 146: a conferência sem a condição de estado.
prova146() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i "s/^   where o.estado in ('avaliacao', 'aguardando_aprovacao', 'agendada', 'em_implementacao')\$/   where true/" "$arquivo"
  grep -q '^   where true$' "$arquivo"
}
# 147: o avanço do registro completo dentro de um bloco que engole o erro.
prova147() {
  local arquivo="$1/$MU_REGISTRO"
  sed -i "s/^    perform public.avancar_mudanca(\(v_id, v_versao, 'aguardando_aprovacao', null, v_conflito, null, null, p_id_correlacao\));\$/    begin perform public.avancar_mudanca(\1); exception when others then null; end;/" "$arquivo"
  grep -q 'exception when others then null; end;$' "$arquivo"
}
# 148: o registro completo vira security definer.
prova148() {
  local arquivo="$1/$MU_REGISTRO"
  sed -i 's/^security invoker$/security definer/' "$arquivo"
  ! grep -q '^security invoker$' "$arquivo"
}
# 149: a conferência e o calendário novo mostram o congelamento ao perfil isolado.
prova149() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i "s/^\( *\)and not privado.perfil_demo_isolado()), '\[\]'::jsonb)/\1and true), '[]'::jsonb)/" "$arquivo"
  [ "$(grep -c "and true), '\[\]'::jsonb)" "$arquivo")" -eq 2 ]
}
# 150: o calendário novo devolve o risco sem pode_ler_interno.
prova150() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i "s/^                 'risco', case when x.interno then x.risco end,\$/                 'risco', x.risco,/" "$arquivo"
  grep -q "^                 'risco', x.risco,$" "$arquivo"
}
# 151: a contagem dos ocultos vira zero (leitura e conferência).
prova151() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i 's/^  v_ocultos := cardinality(v_ids) - jsonb_array_length(v_detalhe);$/  v_ocultos := 0;/' "$arquivo"
  [ "$(grep -c '^  v_ocultos := 0;$' "$arquivo")" -eq 2 ]
}
# 152: o histórico sem o pode_ler_interno.
prova152() {
  local arquivo="$1/$MU_HISTORICO"
  sed -i 's/^  if p_tarefa_id is null or not privado.pode_ler_interno(p_tarefa_id) then$/  if p_tarefa_id is null then/' "$arquivo"
  grep -q '^  if p_tarefa_id is null then$' "$arquivo"
}
# 153: uma função nova executável por anon, numa migração a mais.
prova153() {
  cat >"$1/29991231235959_sabotagem_historico_de_mudanca_para_anon.sql" <<'SQL'
grant execute on function public.ler_historico_de_mudanca(bigint, bigint) to anon;
SQL
  [ -f "$1/29991231235959_sabotagem_historico_de_mudanca_para_anon.sql" ]
}
# 154: a conferência sem o predicado "o que conflita" (o lote).
prova154() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i '/^     and o.lote_demo_id is not distinct from v_lote$/d' "$arquivo"
  ! grep -q 'is not distinct from v_lote' "$arquivo"
}
# 155: o histórico sem a máscara do autor fora do lote.
prova155() {
  local arquivo="$1/$MU_HISTORICO"
  sed -i '/^             when privado.perfil_demo_isolado() and not privado.perfil_do_lote(l.ator_id) then null$/d' "$arquivo"
  ! grep -q 'perfil_do_lote(l.ator_id)' "$arquivo"
}
# 156: os pares do calendário sem exigir as duas CHG visíveis.
prova156() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i 's/^         where c.outro in (select y.id from visiveis y)) p), /         where true) p), /' "$arquivo"
  ! grep -q 'c.outro in (select y.id from visiveis y)' "$arquivo"
}
# 157 a 159: sem as políticas novas, sem as cópias de 100300 e sem o lote em privado.conflitos_mudanca.
prova157() { remover "$1" "$MU_POLITICAS"; }
prova158() { remover "$1" "$MU_COPIAS"; }
prova159() { remover "$1" "$MU_LOTE"; }
# 160: a conferência sem o limite por pessoa.
prova160() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i "/^  if not (select r.cabe from privado.reservar_tentativa_de_limite(/,+2d" "$arquivo"
  ! grep -q 'reservar_tentativa_de_limite' "$arquivo"
}
# 161 e 162: as quatro guardas sem o segundo fator, e sem o papel de atendimento.
prova161() {
  local f
  for f in "$1/$MU_LEITURAS" "$1/$MU_HISTORICO"; do
    sed -i 's/^\(  if auth.uid() is null or not privado.usuario_ativo()\) or not privado.mfa_satisfeito()\( or not privado.eh_atendente() then\)$/\1\2/' "$f"
    ! grep -q 'mfa_satisfeito' "$f" || return 1
  done
}
prova162() {
  local f
  for f in "$1/$MU_LEITURAS" "$1/$MU_HISTORICO"; do
    sed -i 's/^\(  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito()\) or not privado.eh_atendente()\( then\)$/\1\2/' "$f"
    ! grep -q 'eh_atendente' "$f" || return 1
  done
}
# 163: a política de mudancas sem o ramo do titular e do delegado.
prova163() {
  local arquivo="$1/$MU_POLITICAS"
  sed -i '/^    or privado.aprova_a_mudanca(id)$/d' "$arquivo"
  ! grep -q 'aprova_a_mudanca(id)' "$arquivo"
}
# 164: pode_decidir sem a conferência do envolvido.
prova164() {
  local arquivo="$1/$MU_LEITURAS"
  sed -i 's/^         and not privado.envolvido_no_registro(t.id, v_uid)))$/         and true))/' "$arquivo"
  ! grep -q 'envolvido_no_registro' "$arquivo"
}
# 165: o histórico sem a máscara da carga.
prova165() {
  local arquivo="$1/$MU_HISTORICO"
  sed -i 's/^           privado.mascarar_carga_auditoria(a.tabela, a.registro_id, a.tarefa_id, a.\(antes\|depois\)) as /           a.\1 as /' "$arquivo"
  ! grep -q 'mascarar_carga_auditoria' "$arquivo"
}
# 166: o registro completo sem a lista fechada das chaves.
prova166() {
  local arquivo="$1/$MU_REGISTRO"
  sed -i 's/^  if exists (select 1 from jsonb_object_keys(p_dados) as k (chave) where k.chave not in ($/  if false and exists (select 1 from jsonb_object_keys(p_dados) as k (chave) where k.chave not in (/' "$arquivo"
  grep -q '^  if false and exists' "$arquivo"
}
# 167 e 168: a cópia de salvar_mudanca (primeira) e a de contexto_de_mudanca
# (segunda) sem o filtro dos ids visíveis.
mu_sem_filtro() {
  local arquivo="$1" qual="$2"
  awk -v qual="$qual" '/^     where privado.pode_ver_tarefa\(cf.id\)$/ { n++; if (n == qual) { print "     where true"; next } } { print }' \
    "$arquivo" >"$arquivo.novo" && mv "$arquivo.novo" "$arquivo"
  [ "$(grep -c '^     where privado.pode_ver_tarefa(cf.id)$' "$arquivo")" -eq 1 ] && grep -q '^     where true$' "$arquivo"
}
# 167: também na cópia da PEND-596, que tem só salvar_mudanca.
prova167() {
  mu_sem_filtro "$1/$MU_SALVAR" 1 || return 1
  local copia="$1/20270106100200_confere_versao_nula_nas_rpcs_de_problema_e_mudanca.sql"
  sed -i 's/^     where privado\.pode_ver_tarefa(cf\.id)$/     where true/' "$copia"
  grep -q '^     where true$' "$copia" && ! grep -q '^     where privado.pode_ver_tarefa(cf.id)$' "$copia"
}
prova168() { mu_sem_filtro "$1/$MU_SALVAR" 2; }
# 169: as políticas sem o ramo do administrador.
prova169() {
  local arquivo="$1/$MU_POLITICAS"
  sed -i "/^    or (privado.tem_papel('administrador') and privado.pode_ver_tarefa(id))\$/d" "$arquivo"
  ! grep -q "tem_papel('administrador')" "$arquivo"
}
provar_sem 21 "sem o limite de testes no banco" "LIM12a LIM12b LIM12c" prova21
provar_sem 22 "sem a reconferência do reenvio" "LIM13a LIM13b LIM13c LIM13d LIM13e" prova22
provar_sem 23 "com a trava que espera" "LIM14b" prova23
provar_sem 24 "sem a trava do endereço" "LIM14a LIM14b" prova24
provar_sem 25 "sem a isenção dos avisos de segurança e do repasse" "ARA11a ARA11d ARA14d AVS01d AVS04a AVS06d LIM15a LIM15b LIM15c LIM17a LIM17b LIM17c TAD08a TAD08b TAD08c TAD14k TAD23n" prova25
provar_sem 26 "sem o casamento por número" "LIM16a" prova26
provar_sem 27 "sem o resumo complementar" "LIM05h LIM14c" prova27
provar_sem 28 "sem a conferência do isolamento na trava" "LIM14d" prova28
provar_sem 29 "sem os eventos agrupados no reenvio" "LIM13e" prova29
provar_sem 30 "sem a janela do aviso de segurança" "AVS01d AVS04a LIM17a LIM17b LIM17c TAD08a TAD08b TAD08c TAD23n" prova30
provar_sem 31 "sem as guardas do convite e do aceite" "CNV02a CNV02b CNV05a CNV05b CNV05e" prova31
provar_sem 32 "sem o aceite e o link na senha do convite" "CNV07a CNV07b CNV07c CNV07d CNV07e CNV07g CNV08a CNV10a" prova32
provar_sem 33 "sem a trava da reserva do limite" "ENT02a ENT02b POR07a" prova33
provar_sem 34 "com o bootstrap por administrador convidado" "CNV08a CNV10a" prova34
provar_sem 35 "sem o link recente no aceite" "CNV09a CNV09b CNV09c" prova35
provar_sem 36 "sem o fator novo no registro do cadastro" "AVS01c AVS02b AVS05c ENT03e ENT03f ENT03g" prova36
provar_sem 37 "sem a conferência da chave cheia no teto do dia" "ENT04a" prova37
provar_sem 38 "sem a guarda do administrador no desbloqueio" "ENT05a ENT05b ENT05c" prova38
provar_sem 39 "sem a conferência da conta criada pelo seed" "PRV02a PRV02b PRV02h PRV02i PRV02j PRV02k" prova39
provar_sem 40 "sem a recusa com outro administrador" "PRV04a PRV11a PRV11b" prova40
provar_sem 41 "sem a recusa do bootstrap concluído" "PRV08a" prova41
provar_sem 42 "sem a recusa do perfil existente" "PRV02d" prova42
provar_sem 43 "sem a recusa do desbloqueio com outro administrador" "PRV09b" prova43
provar_sem 44 "com a conta do seed reconhecida pelo metadado de usuário" "PRV01e PRV02h PRV02i PRV02j PRV02k" prova44
provar_sem 45 "sem a guarda do isolamento no provisionamento" "PRV10a PRV10b" prova45
provar_sem 46 "sem a recusa de quem não é administrador no desbloqueio" "PRV09c" prova46
provar_sem 47 "sem o aviso do desbloqueio pelo operador" "AVS01b AVS02b AVS03a AVS03b ENT06a ENT06b ENT06c PRV09g PRV09h PRV09i PRV12a TAD09b" prova47
provar_sem 48 "sem o aviso próprio do desbloqueio" "AVS01b AVS02b AVS03a AVS03b AVS05c ENT06a ENT06b ENT06c PRV09h PRV09i PRV12a TAD09b" prova48
provar_sem 49 "sem a trava da instalação no provisionamento" "PRV11a PRV11b" prova49
provar_sem 50 "sem a reautenticação nas ações privilegiadas" "TAD08a TAD08b TAD08c TAD09a TAD09b TAD09c TAD09d TAD09e TAD09f TAD09g TAD09h TAD09l TAD09m TAD15" prova50
provar_sem 51 "sem a guarda do papel nas leituras de acesso" "TAD01a TAD01b TAD01c" prova51
provar_sem 52 "sem a guarda de MFA nas leituras de acesso" "TAD02a TAD02b TAD02c" prova52
provar_sem 53 "sem a conferência do fator estabelecido" "APS06b TAD11a TAD11b TAD11c TAD11d TAD11f TAD11g TAD13a TAD13b TAD13c TAD15" prova53
provar_sem 54 "sem a sessão viva" "TAD12a TAD12b TAD12c TAD12d TAD12e TAD12f TAD12g TAD12i TAD12j" prova54
provar_sem 55 "com o relógio dos fatores de 30 dias" "APS06b TAD11b TAD11f TAD13a TAD13b TAD13c" prova55
provar_sem 56 "sem o gatilho dos fatores" "TAD14a TAD14b TAD14c TAD14f TAD18a TAD18c" prova56
provar_sem 57 "sem o amr do JWT" "TAD10a TAD10c" prova57
provar_sem 58 "sem o gatilho da senha" "TAD16a TAD16c TAD16d TAD16e TAD18b" prova58
provar_sem 59 "com a trava que espera nos gatilhos" "TAD14l TAD16e" prova59
provar_sem 60 "com a janela lida da fila" "TAD14n" prova60
provar_sem 61 "sem o lock_timeout nos gatilhos" "TAD18a TAD18b TAD18c" prova61
provar_sem 62 "com o id_evento do aviso no fuso da conexão" "TAD19a" prova62
provar_sem 63 "com a carga inicial sabotada" "TAD17a TAD17c" prova63
provar_sem 64 "com os avisos de segurança pelas funções antigas" "AVS01a AVS01b AVS01c AVS01d AVS02a AVS02b AVS03a AVS03b AVS04a AVS05c AVS07a AVS07b AVS07c PRV09i TAD22c TAD22d TAD23n" prova64
provar_sem 65 "com a janela do aviso por tipo lida da fila" "AVS04a AVS06a AVS06b" prova65
provar_sem 66 "sem a janela do aviso por tipo" "AVS06a AVS06b AVS07a AVS07b ENT06c LIM17a LIM17b" prova66
provar_sem 67 "sem a guarda do papel na leitura do modo de cadastro" "TAD20b" prova67
provar_sem 68 "sem a guarda de MFA na leitura do modo de cadastro" "TAD20c" prova68
provar_sem 69 "com o aviso do desbloqueio executável pela sessão" "PRV12a PRV12b PRV12c PRV12d" prova69
provar_sem 70 "com a vez do aviso decidida antes de gravar a janela" "AVS06a AVS06b" prova70
provar_sem 71 "com uma função nova que chama o aviso antigo" "AVS05c" prova71
provar_sem 72 "com a leitura sob RLS por bool_and" "PRV13e PRV13f" prova72
provar_sem 73 "com privado.cortar_sessoes executável pela sessão" "PRV12d" prova73
provar_sem 74 "com uma função begin atomic que chama o aviso antigo" "AVS05c" prova74
provar_sem 75 "com uma função que chama o aviso antigo pelo nome entre aspas" "AVS05c" prova75
provar_sem 76 "com uma invoker de privado executável pela sessão" "PRV12e" prova76
provar_sem 77 "sem a conta ativa em privado.usuario_ativo" "ACO01b ACO01d ADG02c ADG02d ADG02g AIB17a AIB19a AIN16e ARA17a ARA17b ARA17c ARA17d ARA17e ARA17f ARA17g ARA17h ARA17i AUT12 AUT13 CDP03b CDP05b CSG13f1 CSG13f2 CSG13f3 CSN25b CSN27d POR01b POR08e POR16d TAD20e m6" prova77
provar_sem 78 "com uma função que chama o aviso antigo com um comentário antes do parêntese" "AVS05c" prova78
provar_sem 79 "com o IP de quem chama na senha definida" "CNV10a" prova79
provar_sem 80 "com o IP de quem chama nos eventos de acesso" "CNV10b CNV10c CNV10e" prova80
provar_sem 85 "sem a recusa do desbloqueio da própria conta" "ENT05d" prova85
provar_sem 86 "sem o aviso à administração no teto do dia" "AVS07a AVS07b AVS07c" prova86
provar_sem 87 "sem a comparação dos papéis esperados" "TAD21b TAD21d" prova87
provar_sem 88 "sem a trava da troca de papéis conferida" "TAD21d" prova88
provar_sem 89 "sem a guarda da administração na troca de papéis conferida" "TAD21c" prova89
provar_sem 90 "com a trava do perfil no modo exclusivo" "TAD22b TAD22c TAD22d TAD23t" prova90
provar_sem 91 "com a trava do teto no modo exclusivo" "TAD22c TAD22d TAD22e" prova91
provar_sem 92 "com uma função que chama o aviso antigo atrás de um -- /* de linha" "AVS05c" prova92
provar_sem 93 "com uma função que chama o aviso antigo pelo nome em U&" "AVS05c" prova93
provar_sem 94 "sem a trava dos administradores no começo das RPCs" "TAD22a TAD23a TAD23b TAD23c TAD23d TAD23e TAD23f TAD23g TAD23h TAD23i TAD23j TAD23k TAD23l TAD23n" prova94
provar_sem 95 "sem a tentativa da trava dos administradores no gatilho" "TAD23l TAD23m TAD23r" prova95
provar_sem 96 "sem a conferência do isolamento no gatilho do último administrador" "TAD23o" prova96
provar_sem 97 "sem o descarte do aviso no app para o perfil anonimizado" "TAD23p" prova97
provar_sem 98 "sem a trava da linha no teto do segundo fator" "TAD22f" prova98
provar_sem 99 "com uma função que chama o aviso antigo atrás de um \$q\$'\$q\$" "AVS05c" prova99
provar_sem 100 "com uma função que chama o aviso antigo atrás de um \$q\$--\$q\$" "AVS05c" prova100
provar_sem 101 "sem a mudança (a) do gatilho do último administrador" "TAD23s" prova101
provar_sem 102 "sem a releitura do titular na retenção" "TAD23t" prova102
provar_sem 103 "sem o bloco de exceção por titular na retenção" "TAD23u" prova103
provar_sem 104 "com a fila do console como security definer" "ATD02b ATD02s ATD09a" prova104
provar_sem 105 "com a linha do tempo como security definer" "ATD02b ATD02h ATD04b ATD09a" prova105
provar_sem 106 "sem a lista fechada da ordem da fila" "ATD03a ATD03b" prova106
provar_sem 115 "sem o for update do assumir" "ATD06c ATD06d ATD07e" prova115
provar_sem 116 "sem a conferência do responsável no assumir" "ATD06c ATD06d ATD07e" prova116
provar_sem 117 "sem a conferência do grupo no assumir" "ATD07a ATD07h" prova117
provar_sem 118 "sem a conferência da versão na classificação" "ATD08a ATD08g ATD08i" prova118
provar_sem 119 "sem a recusa da categoria sensível na classificação" "ATD08b ATD08i ATD08k ATD11a ATD11c" prova119
provar_sem 120 "sem o corte de quem não lê o interno no registro" "ATD05a" prova120
provar_sem 121 "com o corpo da nota excluída ou oculta na linha do tempo" "ATD04c" prova121
provar_sem 122 "sem a recusa da fila de grupo de fora" "ATD02a ATD02c" prova122
provar_sem 123 "sem a guarda da primeira linha das leituras do console" "ATD02d ATD02m ATD02n ATD02o ATD02p ATD12a ATD12b ATD12c ATD12d" prova123

# Spec 0025 (Provas 107 a 114 e 130 a 136): as linhas de forma fixa do
# relato (20261227100200) e das leituras do solicitante (20261227100300).
RELATO_PORTAL="20261227100200_cria_relato_de_problema_pelo_portal.sql"
LEITURAS_SOLICITANTE="20261227100300_cria_leituras_do_solicitante.sql"
# troca LINHA (regex de sed, ancorada) por NOVA no arquivo e confere que a
# forma antiga sumiu e que FICOU continua.
trocar_linha() {
  local arquivo="$1" antiga="$2" nova="$3" sumiu="$4" ficou="$5"
  sed -i "s/$antiga/$nova/" "$arquivo"
  ! grep -qF -- "$sumiu" "$arquivo" && grep -qF -- "$ficou" "$arquivo"
}
prova107() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^     or v\.solicitante_id is distinct from v_uid$' '' \
    'or v.solicitante_id is distinct from v_uid' 'or v_req.solicitante_id is distinct from v_uid'
}
prova108() {
  trocar_linha "$1/$RELATO_PORTAL" '^     or not privado\.alcanca_portal(p_portal_id) then$' '     then' \
    'not privado.alcanca_portal(p_portal_id)' 'p.lote_demo_id is not null'
}
prova109() {
  trocar_linha "$1/$RELATO_PORTAL" "^  select l\.cabe into v_cabe from privado\.reservar_tentativa_de_limite('submissao:' || v_uid::text, 60, 30, false) l;\$" \
    '  v_cabe := true;' "reservar_tentativa_de_limite('submissao:'" 'v_cabe := true;'
}
prova110() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" "^                                        'sera_cancelado', privado\.solicitante_cancela_item(t\.id))\$" \
    "                                        'sera_cancelado', true)" 'solicitante_cancela_item(t.id)' "'sera_cancelado', true)"
}
prova111() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^             and n\.oculta_em is null and n\.excluida_em is null$' '' \
    'n.oculta_em is null' 'where n.tarefa_id = v.id'
}
prova112() {
  trocar_linha "$1/$RELATO_PORTAL" "^    if v_rel\.estado <> 'fechado' then\$" '    if false then' \
    "v_rel.estado <> 'fechado'" '    if false then'
}
prova113() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^          select e\.id, e\.criado_em, k\.tipo, f\.texto$' \
    '          select e.id, e.criado_em, k.tipo, e.resumo as texto' 'k.tipo, f.texto' 'e.resumo as texto'
}
prova114() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^      and v_rel\.prazo_em > now() then$' '      then' \
    'prazo_em > now()' "'situacao', 'em_curso'"
}
prova130() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" "^     and exists (select 1 from public\.papeis_usuario pu where pu\.usuario_id = p\.id and pu\.papel in ('agente', 'coordenador', 'gestor_de_mudancas'))\$" '' \
    'pu.usuario_id = p.id' 't.responsavel_id = p.id'
}
# O lote também passa por privado.pode_ver_tarefa (passa_trava_sensivel):
# a prova tira as duas linhas, senão uma cobre a falta da outra.
prova131() {
  sed -i '/^     or not privado\.pode_ver_tarefa(v\.id)$/d' "$1/$LEITURAS_SOLICITANTE" &&
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^     or (privado\.perfil_demo_isolado() and not privado\.tarefa_do_lote(v\.id)) then$' '     then' \
    'tarefa_do_lote(v.id)' 'tarefa_do_lote(v_req.id)' &&
  ! grep -qF 'pode_ver_tarefa(v.id)' "$1/$LEITURAS_SOLICITANTE"
}
prova132() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^     or v_req\.solicitante_id is distinct from v_uid$' '' \
    'v_req.solicitante_id is distinct from v_uid' 'or v.solicitante_id is distinct from v_uid'
}
prova133() {
  trocar_linha "$1/$RELATO_PORTAL" '^       or v_rel\.solicitante_id is distinct from v_uid$' '' \
    'v_rel.solicitante_id' 'privado.pode_ver_tarefa(v_rel.id)'
}
prova134() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^     or not privado\.mfa_satisfeito() then$' '     then' \
    '     or not privado.mfa_satisfeito() then' 'or not privado.mfa_satisfeito() then'
}
prova135() {
  trocar_linha "$1/$RELATO_PORTAL" '^     and g\.lote_demo_id is not distinct from privado\.meu_lote_demo()$' '' \
    'g.lote_demo_id' "privado.nivel_grupo_tipo(g.id, 'incidente') >= 2"
}
prova136() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^     and (t\.responsavel_id = p\.id or exists .*)$' '' \
    't.responsavel_id = p.id' 'pu.usuario_id = p.id'
}
# 124 a 127 (revisão da 0.24.0, R0231-04 e R0231-05).
prova124() { remover "$1" "$CATEGORIA_SENSIVEL"; }
# 125: as seis funções do console sem o segundo fator.
prova125() {
  local leituras="$1/$LEITURAS_DO_ATENDIMENTO" gravacoes="$1/$ASSUMIR_E_CLASSIFICAR"
  sed -i 's/ or not privado\.mfa_satisfeito() or not privado\.eh_atendente() then$/ or not privado.eh_atendente() then/' "$leituras" "$gravacoes"
  ! grep -q 'mfa_satisfeito() or' "$leituras" "$gravacoes" &&
    [ "$(cat "$leituras" "$gravacoes" | grep -c 'usuario_ativo() or not privado\.eh_atendente() then$')" -eq 6 ]
}
# 126: a fila entrega a prioridade da visão sem conferir a leitura interna.
prova126() {
  trocar_linha "$1/$LEITURAS_DO_ATENDIMENTO" '^           case when b\.interno then (select ti\.prioridade from public\.tarefas_internas ti where ti\.id = b\.id) end$' \
    '           case when true then (select ti.prioridade from public.tarefas_internas ti where ti.id = b.id) end' \
    'when b.interno then (select ti.prioridade' 'when true then (select ti.prioridade'
}
# 127: o filtro de SLA conta a linha sem leitura interna como sem prazo.
prova127() {
  trocar_linha "$1/$LEITURAS_DO_ATENDIMENTO" "^            or (e\.interno and ((e\.relogio is null and 'sem_prazo' = any (v_sla))\$" \
    "            or (true and ((e.relogio is null and 'sem_prazo' = any (v_sla))" 'e.interno and ((e.relogio' 'true and ((e.relogio'
}
provar_sem 124 "sem o gatilho da categoria sensível" "ATD11a ATD11c" prova124
provar_sem 125 "sem o segundo fator nas seis funções do console" "ATD12a ATD12b ATD12c ATD12d ATD12e ATD12f" prova125
provar_sem 126 "com a prioridade na fila sem leitura interna" "ATD13a ATD13b" prova126
provar_sem 127 "com o filtro de SLA sobre linha sem leitura interna" "ATD13c" prova127
provar_sem 107 "sem a posse na leitura do INC do solicitante" "POR08b" prova107
provar_sem 108 "sem o alcance do portal no relato" "POR02b" prova108
provar_sem 109 "sem o limite de submissões no relato" "POR06c POR07a" prova109
provar_sem 110 "com a prévia do cancelamento sempre verdadeira" "POR13a POR13d" prova110
provar_sem 111 "sem o filtro das notas ocultas e excluídas" "POR09a POR09c" prova111
provar_sem 112 "sem a conferência do relacionado fechado" "POR05c" prova112
provar_sem 113 "com o resumo do evento no andamento" "POR11a POR11b" prova113
provar_sem 114 "sem a conferência da previsão no futuro" "POR12c POR12d" prova114
provar_sem 130 "sem o papel no nome de quem atende" "POR10e" prova130
provar_sem 131 "sem o lote nem pode_ver_tarefa na leitura do INC do solicitante" "POR08f" prova131
provar_sem 132 "sem a posse na prévia do cancelamento" "POR13b" prova132
provar_sem 133 "sem a posse do relacionado no relato" "POR05a" prova133
provar_sem 134 "sem o MFA na leitura do INC do solicitante" "POR08g" prova134
provar_sem 135 "sem o lote do grupo no relato" "POR04j POR04n" prova135
provar_sem 136 "sem a relação no nome de quem atende" "POR10f" prova136
provar_sem 140 "a leitura da CHG vira security definer (a RLS da pessoa deixa de valer)" "AMU01h AMU02a" prova140
provar_sem 141 "a leitura sem o corte por pode_ler_interno" "AMU01d AMU01e" prova141
provar_sem 142 "a visão do aprovador sem a conferência da aprovação" "AMU01d" prova142
provar_sem 143 "a linha da guarda (com o raise e o end if) some das quatro leituras" "AMU01i AMU05a AMU15a AMU15b AMU15c AMU15d AMU15e AMU15f AMU15g" prova143
provar_sem 144 "a conferência sem pode_ver_tarefa no detalhe" "AMU02b AMU03a" prova144
provar_sem 145 "a conferência sem a guarda de p_mudanca_id" "AMU05b" prova145
provar_sem 146 "a conferência sem a condição de estado" "AMU04a AMU04b AMU04c" prova146
provar_sem 147 "o avanço do registro completo dentro de um bloco que engole o erro" "AMU07c AMU07j AMU07k" prova147
provar_sem 148 "o registro completo vira security definer" "AIN10 AMU07f AMU07k" prova148
provar_sem 149 "a conferência e o calendário novo mostram o congelamento ao perfil isolado" "AMU03c" prova149
provar_sem 150 "o calendário novo devolve o risco sem pode_ler_interno" "AMU06a" prova150
provar_sem 151 "a contagem dos ocultos vira zero (leitura e conferência)" "AMU02a AMU02b AMU03a AMU04a AMU04b" prova151
provar_sem 152 "o histórico sem o pode_ler_interno" "AMU09d" prova152
provar_sem 153 "uma função nova executável por anon, numa migração a mais" "AMU10a" prova153
provar_sem 154 "a conferência sem o predicado do que conflita (o lote)" "AMU02b AMU03a AMU04a AMU04b" prova154
provar_sem 155 "o histórico sem a máscara do autor fora do lote" "AMU03h" prova155
provar_sem 156 "os pares do calendário sem exigir as duas CHG visíveis" "AMU02d" prova156
provar_sem 157 "sem a restrição da leitura de mudancas e problemas" "AMU11a AMU11b AMU11d AMU11g AMU16d" prova157
provar_sem 158 "sem as cópias filtradas de conflitos e calendário" "AMU12a AMU12b" prova158
provar_sem 159 "sem o lote em privado.conflitos_mudanca" "AMU02a AMU04a AMU04b AMU13a AMU13b" prova159
provar_sem 160 "a conferência sem o limite por pessoa" "AMU14a" prova160
provar_sem 161 "as quatro guardas sem o segundo fator" "AMU15a AMU15b AMU15c AMU15d" prova161
provar_sem 162 "as quatro guardas sem o papel de atendimento" "AMU05a AMU15e AMU15f AMU15g" prova162
provar_sem 163 "a política de mudancas sem o ramo do titular e do delegado" "AMU01e AMU11c AMU11d AMU11e AMU16c AMU16d" prova163
provar_sem 164 "pode_decidir sem a conferência do envolvido" "AMU01g" prova164
provar_sem 165 "o histórico sem a máscara da carga" "AMU09e" prova165
provar_sem 166 "o registro completo sem a lista fechada das chaves" "AMU07g AMU07k" prova166
provar_sem 167 "a cópia de salvar_mudanca sem o filtro dos ids visíveis" "AMU02e" prova167
provar_sem 168 "a cópia de contexto_de_mudanca sem o filtro dos ids visíveis" "AMU02f" prova168
provar_sem 169 "as políticas sem o ramo do administrador" "AMU11h" prova169

# ---------------------------------------------------------------------
# Spec 0024, leva A1: Provas 170 a 182, 284 a 298 e a 299 (C17). Cada uma
# tira uma guarda de uma cópia das migrações e exige só as verificações
# AIN daquela guarda.
# ---------------------------------------------------------------------
AIN_VINCULOS=20261229100000_proteger_vinculos_e_duplicado.sql
AIN_GUARDAS=20261229100100_guardar_estado_e_campos_do_incidente.sql
# Cópia vigente de guardar_resolucao e a guarda do grave (spec 0024, B2).
AIB_GRAVE=20270114100400_tratar_incidente_grave.sql
AIN_RPCS=20261229100200_criar_rpcs_de_vinculo.sql
AIN_SOLUCAO=20261229100300_propagar_solucao_aos_duplicados.sql
AIN_FECHAR=20261229100400_fechar_incidentes_sem_resposta.sql
# Troca toda linha IGUAL à antiga (texto literal) pela nova; falha se não houver.
ain_linha() {
  awk -v a="$2" -v n="$3" '$0 == a { print n; c++; next } { print } END { exit c ? 0 : 1 }' "$1" >"$1.tmp" \
    && mv "$1.tmp" "$1" && ! grep -qxF -- "$2" "$1"
}
prova170() { ain_linha "$1/$AIN_VINCULOS" '  if v_original is null then' '  if false then'; }
prova171() {
  ain_linha "$1/$AIN_VINCULOS" '      for no key update; -- trava do par' '      ;' &&
  ain_linha "$1/$AIN_VINCULOS" '  select t.estado into v_estado from public.tarefas t where t.id = v_original for no key update;' \
    '  select t.estado into v_estado from public.tarefas t where t.id = v_original;' &&
  ain_linha "$1/$AIN_VINCULOS" '    for no key update; -- trava do original' '    ;'
}
prova172() { ain_linha "$1/$AIN_RPCS" '     or not privado.pode_atender_tarefa(v.origem_id)' '     or false'; }
prova173() {
  ain_linha "$1/$AIN_RPCS" "                                              and t.estado not in ('novo', 'em_atendimento', 'em_espera'))) then" \
    '                                              and false)) then'
}
prova174() {
  ain_linha "$1/$AIN_VINCULOS" "     and d.estado not in ('em_implementacao', 'em_revisao', 'fechada') then" '     and false then'
}
prova175() {
  ain_linha "$1/$AIN_FECHAR" "     where t.tipo = 'incidente' and t.estado = 'resolvido' and i.confirmacao_prazo_em <= now() -- candidatos" \
    "     where t.tipo = 'incidente' and t.estado = 'resolvido' -- candidatos" &&
  ain_linha "$1/$AIN_FECHAR" "       where t.id = r.id and t.estado = 'resolvido' and i.confirmacao_prazo_em <= now() -- releitura" \
    "       where t.id = r.id and t.estado = 'resolvido' -- releitura"
}
prova176() {
  ain_linha "$1/$AIN_GUARDAS" "    raise exception 'resolução sem código válido' using errcode = '23514';" '    null;' &&
  ain_linha "$1/$AIN_GUARDAS" "    raise exception 'resolução sem solução' using errcode = '23514';" '    null;' &&
  ain_linha "$1/$AIB_GRAVE" "    raise exception 'resolução sem código válido' using errcode = '23514';" '    null;' &&
  ain_linha "$1/$AIB_GRAVE" "    raise exception 'resolução sem solução' using errcode = '23514';" '    null;'
}
prova177() {
  ain_linha "$1/$AIN_GUARDAS" "    raise exception 'há tarefas abertas' using errcode = '23514';" '    null;' &&
  ain_linha "$1/$AIB_GRAVE" "    raise exception 'há tarefas abertas' using errcode = '23514';" '    null;'
}
prova178() {
  ain_linha "$1/$AIN_GUARDAS" "      raise exception 'prioridade fora da matriz' using errcode = '23514';" '      null;' &&
  ain_linha "$1/$AIN_GUARDAS" "      raise exception 'prioridade só muda pela matriz; a elevada só baixa pelo coordenador' using errcode = '23514';" '      null;'
}
prova179() {
  ain_linha "$1/$AIN_GUARDAS" "      raise exception 'só o coordenador declara incidente grave' using errcode = '42501';" '      null;' &&
  ain_linha "$1/$AIN_GUARDAS" "    raise exception 'só o coordenador muda o incidente grave' using errcode = '42501';" '    null;' &&
  ain_linha "$1/$AIB_GRAVE" "      raise exception 'gravidade só pela função' using errcode = '42501';" '      null;'
}
prova180() { ain_linha "$1/$AIN_GUARDAS" "    raise exception 'só o solicitante confirma a solução' using errcode = '42501';" '    null;'; }
prova181() {
  ain_linha "$1/$AIN_GUARDAS" '  new.confirmacao_prazo_em := old.confirmacao_prazo_em;' '  null;' &&
  ain_linha "$1/$AIN_GUARDAS" '  new.resolvido_por_id := old.resolvido_por_id;' '  null;'
}
prova182() { ain_linha "$1/$AIN_SOLUCAO" '          case when not o.sensivel' '          case when true'; }
prova284() {
  ain_linha "$1/$AIN_VINCULOS" "      raise exception 'o registro já é duplicado de outro' using errcode = '23514';" '      null;' &&
  ain_linha "$1/$AIN_VINCULOS" "      raise exception 'duplicado em cadeia' using errcode = '23514';" '      null;'
}
prova285() { ain_linha "$1/$AIN_GUARDAS" "      raise exception 'incidente não nasce com campos de resolução' using errcode = '23514';" '      null;'; }
prova286() { ain_linha "$1/$AIN_GUARDAS" "      raise exception 'a resolução não muda depois de resolvido' using errcode = '23514';" '      null;'; }
prova287() { ain_linha "$1/$AIN_GUARDAS" "  elsif old.estado = 'resolvido' and new.estado = 'em_atendimento' then" '  elsif false then'; }
prova288() {
  ain_linha "$1/$AIN_GUARDAS" '      new.piso_de_prioridade := new.prioridade;' '      null;' &&
  ain_linha "$1/$AIN_GUARDAS" '    new.piso_de_prioridade := new.prioridade;' '    null;'
}
prova289() {
  ain_linha "$1/$AIN_FECHAR" "       where t.id = r.id and t.estado = 'resolvido' and i.confirmacao_prazo_em <= now() -- releitura" \
    '       where t.id = r.id -- releitura'
}
prova290() {
  ain_linha "$1/$AIN_SOLUCAO" "       and t.estado = 'fechado' and i.codigo_resolucao = 'duplicado'" '       and true' &&
  ain_linha "$1/$AIN_SOLUCAO" "                and nullif(btrim(o.notas_resolucao), '') is not null" '                and true' &&
  ain_linha "$1/$AIN_SOLUCAO" "               then left('Solução: ' || o.notas_resolucao, 20000)" \
    "               then left('Solução: ' || coalesce(o.notas_resolucao, ''), 20000)"
}
prova291() {
  ain_linha "$1/$AIN_GUARDAS" "    when t.grupo_atribuido_id is null then 'falhou'" "    when false then 'falhou'"
}
prova292() { ain_linha "$1/$AIN_VINCULOS" "    raise exception 'incidente reaberto: só o coordenador fecha como duplicado' using errcode = '42501';" '    null;'; }
prova293() { ain_linha "$1/$AIN_RPCS" "    raise exception 'incidente grave resolvido mantém o problema' using errcode = '23514';" '    null;'; }
prova294() { ain_linha "$1/$AIN_GUARDAS" "    raise exception 'incidente resolvido mantém grupo e categoria' using errcode = '23514';" '    null;'; }
prova295() { ain_linha "$1/$AIN_RPCS" '  if not privado.mfa_satisfeito() then' '  if false then'; }
prova296() { ain_linha "$1/$AIN_GUARDAS" "    raise exception 'resolução sem código' using errcode = '23514';" '    null;'; }
prova297() {
  ain_linha "$1/$AIN_VINCULOS" 'create trigger trg_vinculos_guardar after insert on public.vinculos_tarefas' \
    'create trigger trg_vinculos_guardar before insert on public.vinculos_tarefas'
}
prova298() { ain_linha "$1/$AIN_VINCULOS" "    raise exception 'incidente reaberto: só o coordenador cancela' using errcode = '42501';" '    null;'; }
prova299() {
  cat >"$1/29991231235959_funcao_fora_da_lista.sql" <<'SQL'
create or replace function privado.fora_da_lista_c17(p_id bigint) returns void
language sql security definer set search_path = ''
as $$ update public.tarefas set titulo = titulo where id = p_id; $$;
revoke execute on function privado.fora_da_lista_c17(bigint) from public, anon, authenticated, service_role;
SQL
}
provar_sem 170 "sem a recusa de fechar sem vínculo de duplicado" "AIN01a AIN01b" prova170
provar_sem 171 "sem a trava do par e do original" "AIN09a AIN09b" prova171
provar_sem 172 "sem a autoridade no desfazer" "AIN02d" prova172
provar_sem 173 "sem a recusa de desfazer duplicado de origem fechada" "AIN02c" prova173
provar_sem 174 "sem o estado da mudança em causado_por" "AIN03a" prova174
provar_sem 175 "sem a condição de prazo no fechamento automático" "AIN08a" prova175
provar_sem 176 "sem a exigência de código e solução" "AIN04a" prova176
provar_sem 177 "sem a recusa de resolver com tarefa aberta" "AIN04b" prova177
provar_sem 178 "sem a guarda de prioridade" "AIN06a AIN06b AIN06d" prova178
provar_sem 179 "sem a guarda de incidente grave" "AIB14c AIN07a" prova179
provar_sem 180 "sem a recusa de fechar por quem não é o solicitante" "AIN05a" prova180
provar_sem 181 "sem o descarte de prazo e autor da sessão" "AIN05b" prova181
provar_sem 182 "com o texto de original sensível copiado" "AIN05j" prova182
provar_sem 284 "sem o original único e a recusa de cadeia" "AIN01d AIN01e" prova284
provar_sem 285 "sem a recusa de nascer com campos de resolução" "AIN04c" prova285
provar_sem 286 "sem a resolução imutável" "AIN05c" prova286
provar_sem 287 "sem a limpeza na reabertura" "AIN05g" prova287
provar_sem 288 "sem o piso de prioridade" "AIN06b" prova288
provar_sem 289 "sem a releitura no job" "AIN08b" prova289
provar_sem 290 "com a propagação para qualquer vínculo" "AIN05i AIN05k" prova290
provar_sem 291 "sem o grupo no motivo pendente" "AIN04e" prova291
provar_sem 292 "sem a restrição do duplicado de reaberto" "AIN07b" prova292
provar_sem 293 "sem a recusa do último causado_por de grave" "AIN07e" prova293
provar_sem 294 "sem a manutenção de grupo e categoria" "AIN05d" prova294
provar_sem 295 "sem o segundo fator no desfazer" "AIN02e" prova295
provar_sem 296 "sem a recusa do alerta sem código" "AIN04f" prova296
provar_sem 297 "com a guarda do vínculo antes da RLS" "AIN01g AIN01h" prova297
provar_sem 298 "sem a restrição de cancelar reaberto" "AIN07b" prova298
provar_sem 299 "com uma security definer fora da lista" "AIN10" prova299

# Spec 0024, leva A2: Provas 183 a 189, 280, 281 e 283. A 282 não existe: a
# RLS já esconde a nota da ITASK (C11).
AIN_NOTA=20261229100500_adicionar_formato_de_nota.sql
AIN_LEITURAS=20261229100600_criar_leituras_do_incidente.sql
prova183() { ain_linha "$1/$AIN_LEITURAS" '  if not privado.pode_ler_interno(p_tarefa_id) then' '  if false then'; }
prova184() {
  sed -i "/^                and (l\.tabela <> 'tarefas' or k\.campo = any (/d" "$1/$AIN_LEITURAS" &&
    ! grep -qF "l.tabela <> 'tarefas' or" "$1/$AIN_LEITURAS" && grep -qF "l.tabela <> 'incidentes' or" "$1/$AIN_LEITURAS"
}
prova185() {
  ain_linha "$1/$AIN_LEITURAS" "           'texto', case when p.excluida_em is null and p.oculta_em is null then p.corpo end," "           'texto', p.corpo,"
}
prova186() { ain_linha "$1/$AIN_NOTA" '  if n.autor_id is distinct from auth.uid() then' '  if false then'; }
prova187() { ain_linha "$1/$AIN_NOTA" '  if n.criado_em <= now() - make_interval(mins => privado.janela_da_nota()) then' '  if false then'; }
prova188() { ain_linha "$1/$AIN_NOTA" '  if not privado.pode_ver_tarefa(n.tarefa_id) then' '  if false then'; }
prova189() {
  ain_linha "$1/$AIN_NOTA" "  with check (formato = 'texto' or privado.pode_escrever_interno(tarefa_id));" '  with check (true);'
}
prova280() {
  trocar_linha "$1/$AIN_LEITURAS" 'privado\.mascarar_carga_auditoria(a\.tabela, a\.registro_id, a\.tarefa_id, \(a\.[a-z]*\))' '\1' \
    'privado.mascarar_carga_auditoria' 'end as depois'
}
prova281() { ain_linha "$1/$AIN_LEITURAS" '  if not privado.mfa_satisfeito() then' '  if false then'; }
prova283() {
  ain_linha "$1/$AIN_LEITURAS" '  if not privado.eh_atendente() then -- ler_tarefa_de_incidente' '  if false then'
}
provar_sem 183 "sem a leitura interna no histórico" "AIN14e" prova183
provar_sem 184 "sem a lista de colunas do histórico" "AIN14b" prova184
provar_sem 185 "com o corpo da nota excluída na linha do tempo" "AIN13b" prova185
provar_sem 186 "sem a conferência do autor da nota" "AIN12e AIN12f" prova186
provar_sem 187 "sem a janela de 15 minutos" "AIN12b" prova187
provar_sem 188 "sem a leitura do registro ao editar a nota" "AIN12j" prova188
provar_sem 189 "sem a restrição do formato da nota" "AIN11b" prova189
provar_sem 280 "sem a máscara da LGPD no histórico" "AIN14j" prova280
provar_sem 281 "sem o segundo fator no histórico" "AIN14h" prova281
provar_sem 283 "sem o papel de atendimento na tarefa" "AIN15d" prova283

# R0220-02 da revisão da 0.22.0 (Provas 300 a 309): as guardas da spec 0025
# que o ensaio não conferia, uma verificação nova para cada uma.
BUSCA_DO_PORTAL="20261227100000_cria_busca_do_portal.sql"
prova300() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^  if v_uid is null or not privado\.usuario_ativo() or not privado\.mfa_satisfeito() then$' \
    '  if v_uid is null or not privado.usuario_ativo() then' \
    'usuario_ativo() or not privado.mfa_satisfeito() then' '  if v_uid is null or not privado.usuario_ativo() then'
}
# Como na Prova 131: o lote também passa por privado.pode_ver_tarefa, então a
# prova tira as duas linhas da prévia.
prova301() {
  sed -i '/^     or not privado\.pode_ver_tarefa(v_req\.id)$/d' "$1/$LEITURAS_SOLICITANTE" &&
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^     or (privado\.perfil_demo_isolado() and not privado\.tarefa_do_lote(v_req\.id)) then$' '     then' \
    'tarefa_do_lote(v_req.id)' 'tarefa_do_lote(v.id)' &&
  ! grep -qF 'pode_ver_tarefa(v_req.id)' "$1/$LEITURAS_SOLICITANTE"
}
prova302() {
  trocar_linha "$1/$BUSCA_DO_PORTAL" "^            or (t\.tipo = 'incidente' and t\.solicitante_id = v_uid)\$" \
    "            or (t.tipo = 'incidente')" "t.tipo = 'incidente' and t.solicitante_id = v_uid" "or (t.tipo = 'incidente')"
}
prova303() {
  trocar_linha "$1/$BUSCA_DO_PORTAL" '^                and (t\.solicitante_id = v_uid$' \
    '                and (true' 'and (t.solicitante_id = v_uid' 'i.beneficiario_id = v_uid'
}
prova304() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" '^                  and not (privado\.perfil_demo_isolado() and g\.lote_demo_id is distinct from v_lote)),$' \
    '                  ),' 'g.lote_demo_id is distinct from v_lote' 'where g.id = v.grupo_atribuido_id'
}
prova305() {
  trocar_linha "$1/$BUSCA_DO_PORTAL" "^         where a\.estado = 'publicado'\$" '         where true' \
    "a.estado = 'publicado'" "a.visibilidade in ('portal', 'publico')"
}
prova306() {
  trocar_linha "$1/$BUSCA_DO_PORTAL" '^         where i\.publicado$' '         where true' \
    'where i.publicado' 'ip.item_catalogo_id = i.id'
}
prova307() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" "^   where r\.tarefa_id = v\.id and d\.nivel = 'pedido' and d\.metrica = 'resolucao' and r\.concluido_em is null\$" \
    "   where r.tarefa_id = v.id and d.nivel = 'pedido' and d.metrica = 'resolucao'" \
    'r.concluido_em is null' "d.metrica = 'resolucao'"
}
prova308() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" "^  if found and not privado\.estado_terminal('incidente', v\.estado) then\$" \
    '  if found then' "estado_terminal('incidente', v.estado)" '  if found then'
}
prova309() {
  trocar_linha "$1/$LEITURAS_SOLICITANTE" "^       and not privado\.estado_terminal(t\.tipo, t\.estado)), '\[\]'::jsonb));\$" \
    "       ), '[]'::jsonb));" 'estado_terminal(t.tipo, t.estado)' "       ), '[]'::jsonb));"
}
provar_sem 300 "sem o MFA na prévia do cancelamento" "POR18a" prova300
provar_sem 301 "sem o lote nem pode_ver_tarefa na prévia do cancelamento" "POR18b" prova301
provar_sem 302 "sem a posse do INC no número da busca" "POR19a" prova302
provar_sem 303 "sem a posse do RITM no número da busca" "POR19b" prova303
provar_sem 304 "sem o lote da equipe na leitura do INC do solicitante" "POR20a" prova304
provar_sem 305 "sem o filtro de publicado dos artigos da busca" "POR21a" prova305
provar_sem 306 "sem o filtro de publicado dos itens da busca" "POR21b" prova306
provar_sem 307 "sem o filtro do relógio concluído no prazo" "POR22a" prova307
provar_sem 308 "sem o corte do INC encerrado no prazo" "POR22b" prova308
provar_sem 309 "sem o corte do item terminado na prévia" "POR18c" prova309
# Spec 0028, entrega A (central de aprovações), provas 210 a 214 e 223 a 227.
MFA_PEDIDO="20261231100000_fecha_segundo_fator_das_leituras_do_pedido.sql"
LEITURAS_APROVACAO="20261231100100_cria_leituras_de_aprovacao.sql"
TRAVAS_DECISAO="20261231100150_ordena_travas_da_decisao.sql"
FORA_DA_CENTRAL="20261231100160_fecha_sensivel_por_delegacao_fora_da_central.sql"
prova210() { remover "$1" "$MFA_PEDIDO"; }
prova211() {
  trocar_linha "$1/$LEITURAS_APROVACAO" ' or not privado\.mfa_satisfeito() then$' ' then' \
    'mfa_satisfeito' 'if v_uid is null or not privado.usuario_ativo() then'
}
prova212() {
  trocar_linha "$1/$LEITURAS_APROVACAO" '^  if v_papel is null then$' '  if false then' \
    'if v_papel is null' 'if false then'
}
prova213() {
  trocar_linha "$1/$LEITURAS_APROVACAO" 'privado\.envolvido_no_registro([^)]*)' 'false' \
    'privado.envolvido_no_registro' 'privado.nivel_corrente(a.id)'
}
prova214() {
  trocar_linha "$1/$LEITURAS_APROVACAO" '^          from public\.notas_publicas n$' \
    '          from (select id, tarefa_id, autor_id, corpo, criado_em, oculta_em, excluida_em from public.notas_publicas union all select id, tarefa_id, autor_id, corpo, criado_em, null, null from public.notas_privadas) n' \
    '          from public.notas_publicas n' 'public.notas_privadas'
}
prova223() {
  trocar_linha "$1/$LEITURAS_APROVACAO" "^    when a\.estado = 'pendente'$" '    when true' \
    "    when a.estado = 'pendente'" 'when true'
}
prova224() {
  trocar_linha "$1/$LEITURAS_APROVACAO" '^     and not t\.sensivel$' '' 'not t.sensivel' 'privado.delegacao_cobre' &&
    trocar_linha "$1/$TRAVAS_DECISAO" 'not t\.sensivel and ' '' 'not t.sensivel and' 'privado.delegacao_cobre'
}
prova225() {
  trocar_linha "$1/$TRAVAS_DECISAO" '^  perform 1 from public\.tarefas t where t\.id = v_[a-z]* for no key update;$' '' \
    'for no key update;' 'for update of a'
}
prova226() {
  trocar_linha "$1/$LEITURAS_APROVACAO" '^    and (not privado\.perfil_demo_isolado() or privado\.tarefa_do_lote(t\.id));$' '    ;' \
    'privado.tarefa_do_lote' 'privado.papel_na_aprovacao'
}
CHAT_EM_ORDEM="20261231100370_chat_trava_o_pedido_antes_da_aprovacao.sql"
# A 100370 recopia a decisão pelo chat: sai junto, senão a prova passa sem a regra.
prova227() { remover "$1" "$FORA_DA_CENTRAL" "$CHAT_EM_ORDEM"; }
provar_sem 210 "sem o segundo fator no cabeçalho do pedido e nas tarefas irmãs" "ARA01a ARA01b" prova210
provar_sem 211 "sem o segundo fator nas leituras das aprovações" "ARA01c ARA01d ARA01e ARA01f" prova211
provar_sem 212 "sem a guarda de quem lê a aprovação" "ARA03a ARA03b ARA03c ARA03d ARA03e ARA03f ARA03h ARA11d ARA16a" prova212
provar_sem 213 "sem a recusa de quem está envolvido no registro" "ARA02a ARA02b ARA02c ARA02d ARA03h ARA25a" prova213
provar_sem 214 "com a nota privada na leitura do aprovador" "ARA04a ARA24a" prova214
provar_sem 223 "sem o estado na condição da delegação" "ARA03b ARA03c" prova223
provar_sem 224 "com a delegada no registro sensível" "ARA02c ARA02d ARA02g ARA03f" prova224
provar_sem 225 "sem as travas do pedido e do registro antes da aprovação" "ARA15" prova225
provar_sem 226 "sem o lote de demonstração nas aprovações" "ARA16a ARA18b" prova226
provar_sem 227 "com a delegada no registro sensível fora da central" "ARA02i ARA02k ARA21" prova227
prova228() { remover "$1" "$REPASSE_SENSIVEL" "$REPASSE_EM_NOME"; }
provar_sem 228 "com o repasse de registro sensível para a pessoa delegada" "ARA11a ARA11d ARA14d" prova228
# Spec 0028, entrega B (RITM no console e cancelamento), provas 215 a 219 e 310.
LEITURA_DO_RITM="20261231100200_cria_leitura_do_ritm_do_atendimento.sql"
CANCELAMENTO_DO_AGENTE="20261231100300_cria_cancelamento_do_pedido_pelo_agente.sql"
prova215() {
  trocar_linha "$1/$LEITURA_DO_RITM" '^     or not (privado\.pode_ver_tarefa(v\.id) and privado\.pode_ler_interno(v\.id))$' '' \
    'privado.pode_ler_interno' 'privado.eh_atendente()'
}
prova216() {
  trocar_linha "$1/$CANCELAMENTO_DO_AGENTE" '^  if not privado\.mfa_satisfeito() then -- cancelamento$' '  if false then' \
    'mfa_satisfeito' 'if false then'
}
prova217() {
  trocar_linha "$1/$CANCELAMENTO_DO_AGENTE" "^  if v_atuais = '\[\]'::jsonb then\$" '  if false then' \
    "if v_atuais = '[]'" 'if false then'
}
prova218() {
  trocar_linha "$1/$LEITURA_DO_RITM" '^           and privado\.pode_ver_tarefa(i\.id) -- irmaos$' '' \
    '-- irmaos' 'i.id <> v.id'
}
prova219() {
  trocar_linha "$1/$CANCELAMENTO_DO_AGENTE" '^  if v_pedidos is distinct from v_atuais then$' '  if false then' \
    'v_pedidos is distinct' 'if false then'
}
prova310() {
  trocar_linha "$1/$LEITURA_DO_RITM" '^     and privado\.pode_atender_tarefa(t\.id) -- cancelaveis$' \
    '     and privado.pode_ver_tarefa(t.id)' '-- cancelaveis' 'privado.pode_ver_tarefa(t.id)'
}
provar_sem 215 "sem a guarda de quem lê o RITM no console" "ARA07d ARA07e" prova215
provar_sem 216 "sem o segundo fator no cancelamento pelo agente" "ARA08a ARA08b" prova216
provar_sem 217 "sem a recusa do conjunto recalculado vazio" "ARA08f" prova217
provar_sem 218 "sem o filtro dos itens irmãos visíveis" "ARA07b ARA07c" prova218
provar_sem 219 "sem a comparação do conjunto informado" "ARA08d ARA09a ARA09b" prova219
provar_sem 310 "cancelando o que a pessoa vê, não o que atende" "ARA07c ARA08c ARA08d ARA10a ARA10b ARA10c ARA10d ARA10e" prova310
# Achados da revisão da 0.24.0 (R0231-06 e R0231-07), provas 311 a 315.
ORDEM_DO_ITEM="20261231100360_cancelamento_do_item_trava_o_pedido_antes.sql"
prova311() {
  local f
  for f in "$LEITURAS_APROVACAO" 20261231100150_ordena_travas_da_decisao.sql \
    "$FORA_DA_CENTRAL" "$LEITURA_DO_RITM" "$CANCELAMENTO_DO_AGENTE"; do
    trocar_linha "$1/$f" ' or not privado\.usuario_ativo()' '' 'not privado.usuario_ativo()' "'não autenticado'" || return 1
  done
}
prova312() {
  trocar_linha "$1/$LEITURAS_APROVACAO" '^     where a\.numero = p_cursor and privado\.papel_na_aprovacao(a\.id, v_uid) is not null;$' \
    '     where a.numero = p_cursor;' 'papel_na_aprovacao(a.id, v_uid) is not null' 'where a.numero = p_cursor;' &&
  trocar_linha "$1/$LEITURAS_APROVACAO" '^     and privado\.papel_na_aprovacao(a\.id, p_uid) is not null;$' \
    '     and true;' 'papel_na_aprovacao(a.id, p_uid) is not null' '     and true;'
}
prova313() {
  trocar_linha "$1/$FORA_DA_CENTRAL" '^       and not privado\.envolvido_no_registro(a\.tarefa_id, v_uid)$' '' \
    'not privado.envolvido_no_registro(a.tarefa_id, v_uid)' 'public.minhas_aprovacoes'
}
prova314() { remover "$1" "$ORDEM_DO_ITEM"; }
prova315() { remover "$1" "$CHAT_EM_ORDEM"; }
provar_sem 311 "sem a conta ativa nas funções da central e do RITM" "ARA17a ARA17b ARA17c ARA17d ARA17e ARA17f ARA17g ARA17h ARA17i" prova311
provar_sem 312 "sem o alcance no cursor e na aba Decididas" "ARA18a ARA18b ARA25a" prova312
provar_sem 313 "sem o envolvido em minhas_aprovacoes" "ARA19" prova313
provar_sem 314 "com o cancelamento do item travando o item antes do pedido" "ARA20 ARA21" prova314
provar_sem 315 "com o chat travando a aprovação antes do registro" "ARA21" prova315
# Spec 0029, fase A: as linhas de forma fixa das leituras da base.
LEITURAS_DA_BASE="20270101100000_cria_leituras_da_base_de_conhecimento.sql"
# Troca (ou apaga, com nova vazia) cada linha igual a LINHA inteira e exige
# que ela existisse e tenha sumido.
sem_linha() {
  local arquivo="$1" linha="$2" nova="${3:-}"
  grep -qxF -- "$linha" "$arquivo" || return 1
  python3 -I - "$arquivo" "$linha" "$nova" <<'PY'
import sys
arquivo, linha, nova = sys.argv[1:]
linhas = open(arquivo, encoding='utf-8').read().split('\n')
saida = [nova if l == linha else l for l in linhas if not (l == linha and not nova)]
open(arquivo, 'w', encoding='utf-8').write('\n'.join(saida))
PY
  ! grep -qxF -- "$linha" "$arquivo"
}
# Cópia vigente de public.buscar_global (R0290-01).
BUSCA_GLOBAL="20270102100000_filtra_invisiveis_no_prefiltro_da_busca.sql"
# As duas camadas da visibilidade: o pré-filtro (trava do sensível, alcance e
# nota privada) e a conferência por registro. Tirar só a segunda não muda nada.
sem_trava_no_prefiltro() { sem_linha "$1/$BUSCA_GLOBAL" '         and (not t.sensivel' '         and (true'; }
prova230() {
  sem_linha "$1/$LEITURAS_DA_BASE" '  if not privado.mfa_satisfeito() then' '  if false then' &&
    sem_linha "$1/$BUSCA_GLOBAL" '  if not privado.mfa_satisfeito() then' '  if false then'
}
prova231() {
  sem_linha "$1/$BUSCA_GLOBAL" "  if not (v_papeis && array['agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor']::text[]) then" '  if false then'
}
prova232() {
  sem_linha "$1/$BUSCA_GLOBAL" '        v_ve := privado.pode_ver_tarefa(r.id);' '        v_ve := true;' &&
    sem_trava_no_prefiltro "$1"
}
prova233() {
  sem_linha "$1/$BUSCA_GLOBAL" '          v_interno := privado.pode_ler_interno(r.id);' '          v_interno := true;' &&
    sem_linha "$1/$BUSCA_GLOBAL" '              or ((v_auditor' '              or ((true'
}
# 128 e 129 (R0290-01): só o pré-filtro; a conferência por registro fica.
prova128() { sem_trava_no_prefiltro "$1"; }
prova129() { sem_linha "$1/$BUSCA_GLOBAL" '              or ((v_auditor' '              or ((true'; }
# 282 (R0290-02): sem o alcance no pré-filtro e sem pode_ver_tarefa.
prova282() {
  sem_linha "$1/$BUSCA_GLOBAL" '        v_ve := privado.pode_ver_tarefa(r.id);' '        v_ve := true;' &&
    sem_linha "$1/$BUSCA_GLOBAL" '         and (v_total_ve' '         and (true'
}
# 316 e 317 (R0290-04 e R0290-05).
DELEGADO_SENSIVEL="20270102100100_fecha_sensivel_ao_delegado_nas_linhas_da_mudanca.sql"
prova316() {
  sem_linha "$1/$DELEGADO_SENSIVEL" '                 and not exists (select 1 from public.tarefas s where s.id = a.tarefa_id and s.sensivel))));' '                 and true)));'
}
prova317() {
  sem_linha "$1/$MU_HISTORICO" "       and (a.tabela <> 'vinculos_tarefas' or (privado.pode_ver_tarefa((coalesce(a.depois, a.antes) ->> 'origem_id')::bigint) and privado.pode_ver_tarefa((coalesce(a.depois, a.antes) ->> 'destino_id')::bigint)))"
}
prova234() {
  sed -i 's/coalesce(n\.oculta_em, n\.excluida_em) is null/true/g' "$1/$BUSCA_GLOBAL" &&
    ! grep -qF 'coalesce(n.oculta_em' "$1/$BUSCA_GLOBAL"
}
prova235() {
  sem_linha "$1/$BUSCA_GLOBAL" "  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('busca:' || v_uid::text, 60, 60, false) l;" '  v_cabe := true;'
}
prova236() { sem_linha "$1/$BUSCA_GLOBAL" "         and a.estado = 'publicado'"; }
prova237() { sem_linha "$1/$BUSCA_GLOBAL" '         where p.anonimizado_em is null' '         where true'; }
prova238() { sem_linha "$1/$BUSCA_GLOBAL" '           and (not v_demo or p.lote_demo_id is not null or p.id = v_uid)'; }
prova240() {
  sem_linha "$1/$BUSCA_GLOBAL" '         and (not v_demo or (t.lote_demo_id is not null and (t.grupo_atribuido_id is null or privado.grupo_do_lote(t.grupo_atribuido_id)) and (t.solicitante_id is null or privado.perfil_do_lote(t.solicitante_id)) and (t.responsavel_id is null or privado.perfil_do_lote(t.responsavel_id))))'
}
prova241() { sem_linha "$1/$BUSCA_GLOBAL" '          if v_interno then' '          if true then'; }
prova242() { sem_linha "$1/$BUSCA_GLOBAL" '           and (p.ativo or v_admin)'; }
prova243() { sem_linha "$1/$BUSCA_GLOBAL" '         and (a.lote_demo_id is not null or not v_demo)'; }
prova244() {
  sed -i 's/^      v_ve := not r\.sensivel and (/      v_ve := (/' "$1/$BUSCA_GLOBAL" && ! grep -qF 'v_ve := not r.sensivel' "$1/$BUSCA_GLOBAL" &&
    sem_linha "$1/$BUSCA_GLOBAL" '              or v_auditor' '              or v_total_ve'
}
prova239() {
  sem_linha "$1/$LEITURAS_DA_BASE" "           and (privado.tem_papel('administrador') or privado.nivel_artigo_na_categoria(c.id) >= 2)"
}
prova245() {
  sem_linha "$1/$LEITURAS_DA_BASE" "  if not privado.eh_atendente() and not (privado.papeis_atuais() && array['administrador', 'auditor']::text[]) then" '  if false then'
}
prova246() { sem_linha "$1/$LEITURAS_DA_BASE" '         and privado.pode_ler_artigo_interno(a.id)'; }
prova247() { sem_linha "$1/$LEITURAS_DA_BASE" '         and (a.lote_demo_id is not null or not privado.perfil_demo_isolado())'; }
prova248() {
  sem_linha "$1/$LEITURAS_DA_BASE" "  if not privado.eh_atendente() and not privado.tem_papel('administrador') then" '  if false then'
}
prova249() {
  sem_linha "$1/$LEITURAS_DA_BASE" '           and (p.lote_demo_id is not null or not privado.perfil_demo_isolado())' &&
    sem_linha "$1/$LEITURAS_DA_BASE" '           and privado.alcanca_portal(p.id)' &&
    sem_linha "$1/$LEITURAS_DA_BASE" '           and (not privado.perfil_demo_isolado() or s.dono_id is null or privado.perfil_do_lote(s.dono_id))'
}
provar_sem 230 "sem o MFA nas leituras da base e na busca" "ACO02 ACO20a ACO24a" prova230
provar_sem 231 "sem o papel na busca" "ACO03" prova231
provar_sem 232 "sem pode_ver_tarefa na busca" "ACO05 ACO05b ACO06 ACO32a ACO32c ACO33b" prova232
provar_sem 233 "sem pode_ler_interno na nota privada da busca" "ACO05b ACO07a ACO07b ACO32b" prova233
provar_sem 234 "com nota oculta ou excluída casando na busca" "ACO08a ACO08b ACO08c ACO08d" prova234
provar_sem 235 "sem a reserva do limite da busca" "ACO14" prova235
provar_sem 236 "sem o estado publicado nos artigos da busca" "ACO09" prova236
provar_sem 237 "sem o corte da anonimizada na busca" "ACO10a" prova237
provar_sem 238 "sem a demonstração nas pessoas da busca" "ACO12" prova238
provar_sem 239 "sem o nível nas categorias das opções" "ACO16" prova239
provar_sem 240 "sem a demonstração nos registros da busca" "ACO17" prova240
provar_sem 241 "sem a leitura interna no nome do grupo" "ACO06 ACO18" prova241
provar_sem 242 "sem o corte da inativa na busca" "ACO10b" prova242
provar_sem 243 "sem o lote nos artigos da busca" "ACO19" prova243
provar_sem 244 "sem o not sensivel do atalho da busca" "ACO06 ACO33b" prova244
provar_sem 245 "sem o papel na lista da base" "ACO21" prova245
provar_sem 246 "sem a leitura interna por linha na lista" "ACO22" prova246
provar_sem 247 "sem o lote na lista" "ACO23" prova247
provar_sem 248 "sem o papel nas opções" "ACO25a ACO25b" prova248
provar_sem 249 "sem o lote e o alcance nos portais e serviços das opções" "ACO26a ACO26b ACO27" prova249
provar_sem 128 "sem a trava do sensível no pré-filtro da busca" "ACO32a ACO32c" prova128
provar_sem 129 "com a nota privada sem a leitura interna no pré-filtro da busca" "ACO32b" prova129
provar_sem 282 "sem o alcance no pré-filtro nem pode_ver_tarefa na busca" "ACO04a ACO04c ACO04d ACO04k ACO11a ACO29d ACO31a ACO31b" prova282
provar_sem 316 "com a delegada lendo a linha da mudança sensível" "AMU16b" prova316
provar_sem 317 "com o vínculo invisível no Histórico da mudança" "AMU17b" prova317
# Spec 0027: problemas no atendimento e configuração de mudanças. As linhas de
# forma fixa L1 a L29 (seção 6 da spec).
PRB_LEITURAS="20261230100000_cria_leituras_de_problema_do_atendimento.sql"
PRB_FILTRO="20261230100100_filtra_incidentes_ocultos_do_problema.sql"
PRB_REGISTRO="20261230100200_recusa_sensivel_no_registro_de_problema.sql"
PRB_VINCULO="20261230100300_liga_problema_a_mudanca_causadora.sql"
PRB_DECISOES="20261230100400_protege_decisoes_do_coordenador_de_problema.sql"
CFG_MUDANCAS="20261230100500_cria_configuracao_de_mudancas.sql"
PRB_ERRO_CONHECIDO="20261230100600_recusa_erro_conhecido_de_problema_sensivel.sql"
# Cópia vigente das duas leituras (PEND-593) e das RPCs com a conferência da
# versão (PEND-596): a sabotagem vai na cópia antiga e na nova, senão a nova
# vence e a prova passa sem a correção.
PRB_LOTE="20270106100100_aplica_lote_nas_leituras_de_problema.sql"
VERSAO_NULA="20270106100200_confere_versao_nula_nas_rpcs_de_problema_e_mudanca.sql"
nas_leituras() { sem_linha "$1/$PRB_LEITURAS" "$2" "${3:-}" && sem_linha "$1/$PRB_LOTE" "$2" "${3:-}"; }
no_filtro() { sem_linha "$1/$PRB_FILTRO" "$2" "${3:-}" && sem_linha "$1/$VERSAO_NULA" "$2" "${3:-}"; }
PRB_L1='  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then'
prova190() { nas_leituras "$1" "$PRB_L1" '  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then'; }
prova191() {
  nas_leituras "$1" "  if not found or v.tipo <> 'problema' or not privado.pode_ver_tarefa(v.id) then" "  if not found or v.tipo <> 'problema' then"
}
prova192() { nas_leituras "$1" '  if not privado.pode_ler_interno(v.id) then' '  if false then'; }
prova193() { nas_leituras "$1" '       and privado.pode_ver_tarefa(i.id);' '       and true;'; }
prova194() {
  nas_leituras "$1" "       and privado.pode_ver_tarefa(f.id)), '[]'::jsonb)," "       and true), '[]'::jsonb)," &&
    nas_leituras "$1" "       and privado.pode_ver_tarefa(c.id)), '[]'::jsonb)," "       and true), '[]'::jsonb)," &&
    nas_leituras "$1" "             'resultado', case when privado.pode_ler_interno(m.id) or privado.aprova_a_mudanca(m.id) or privado.tem_papel('administrador') then m.resultado end)" \
      "             'resultado', m.resultado)"
}
prova195() { sem_linha "$1/$PRB_FILTRO" "        and privado.pode_ver_tarefa(x.id)), '[]'::jsonb)" "        and true), '[]'::jsonb)"; }
prova196() { nas_leituras "$1" '      if not v_sensivel then' '      if true then'; }
prova197() { no_filtro "$1" '    if not privado.pode_ver_tarefa(v_i) then' '    if false then'; }
prova198() { sem_linha "$1/$PRB_REGISTRO" '  if not v_sensivel then' '  if true then'; }
prova199() {
  sem_linha "$1/$PRB_REGISTRO" '  if exists (select 1 from public.categorias_registro c where c.id = p_categoria_id and c.sensivel) then' '  if false then'
}
prova200() {
  sem_linha "$1/$PRB_VINCULO" "  if new.tipo = 'causado_por' and not ((o.tipo = 'incidente' and d.tipo in ('mudanca', 'problema')) or (o.tipo = 'problema' and d.tipo = 'mudanca')) then" \
    "  if new.tipo = 'causado_por' and not (o.tipo in ('incidente', 'problema', 'mudanca') and d.tipo in ('mudanca', 'problema')) then"
}
prova201() { remover "$1" "$PRB_DECISOES"; }
prova202() { sem_linha "$1/$CFG_MUDANCAS" '  if not (v_gestor or v_admin) then' '  if false then'; }
prova203() { sem_linha "$1/$CFG_MUDANCAS" '  if (select privado.perfil_demo_isolado()) then' '  if false then'; }
prova204() {
  sem_linha "$1/$CFG_MUDANCAS" "  if not (privado.tem_papel('gestor_de_mudancas') or privado.tem_papel('administrador')) then" '  if false then'
}
prova205() { sem_linha "$1/$CFG_MUDANCAS" '  if privado.perfil_demo_isolado() then' '  if false then'; }
prova206() { sem_linha "$1/$CFG_MUDANCAS" '  if v.fim < now() then' '  if false then'; }
prova207() { sem_linha "$1/$CFG_MUDANCAS" '  if v_atual is distinct from p_atualizado_em then' '  if false then'; }
# 208 e 276: sem a trilha; a 276 tira só a das tabelas filhas.
sem_trilha_da_configuracao() {
  local arquivo="$1" tabela
  shift
  for tabela in "$@"; do
    sed -i "/^create trigger trg_auditoria_$tabela /,+1d" "$arquivo"
    ! grep -q "^create trigger trg_auditoria_$tabela " "$arquivo" || return 1
  done
}
prova208() {
  sem_trilha_da_configuracao "$1/$CFG_MUDANCAS" modelos_mudanca congelamentos_mudanca tarefas_modelo_mudanca servicos_congelamento
}
prova209() { sem_linha "$1/$CFG_MUDANCAS" '  delete from public.servicos_congelamento where congelamento_id = p_id;'; }
prova270() {
  sem_linha "$1/$PRB_ERRO_CONHECIDO" "    if new.categoria_id is null or btrim(new.titulo) = '' or btrim(new.corpo) = '' then" '    if false then'
}
prova271() {
  sem_linha "$1/$PRB_DECISOES" '    if not coalesce(privado.coordena_grupo(old.grupo_atribuido_id), false) then' \
    '    if not coalesce(privado.coordena_grupo(new.grupo_atribuido_id), false) then'
}
prova272() {
  sem_linha "$1/$PRB_DECISOES" "  if new.grupo_atribuido_id is distinct from old.grupo_atribuido_id and old.grupo_atribuido_id is not null and not (coalesce(privado.coordena_grupo(old.grupo_atribuido_id), false) or privado.tem_papel('administrador')) then" '  if false then'
}
prova273() { no_filtro "$1" "    if privado.motivo_incidente_pendente(v_i) = 'sem_permissao' then" '    if false then'; }
prova274() {
  sem_linha "$1/$PRB_ERRO_CONHECIDO" '      if exists (select 1 from public.tarefas t where t.id = new.problema_id and t.sensivel) then' '      if false then' &&
    sem_linha "$1/$PRB_ERRO_CONHECIDO" '  if t.sensivel then' '  if false then'
}
prova275() { sem_linha "$1/$CFG_MUDANCAS" '  if p_fim <= now() then' '  if false then'; }
prova276() { sem_trilha_da_configuracao "$1/$CFG_MUDANCAS" tarefas_modelo_mudanca servicos_congelamento; }
prova277() { sem_linha "$1/$CFG_MUDANCAS" '  if v.versao is distinct from p_versao then' '  if false then'; }
prova278() { nas_leituras "$1" '        and (p.lote_demo_id is not null or not (select privado.perfil_demo_isolado()))'; }
prova279() {
  nas_leituras "$1" "$PRB_L1" '  if auth.uid() is null or not privado.usuario_ativo() or not privado.eh_atendente() then' &&
    sem_linha "$1/$CFG_MUDANCAS" '  v_uid := privado.exigir_sessao_ativa();' '  v_uid := auth.uid();'
}
provar_sem 190 "sem o papel nas leituras do problema" "APB01a APB01a2" prova190
provar_sem 191 "sem pode_ver_tarefa no problema" "APB01c APB01d" prova191
provar_sem 192 "sem a leitura reduzida" "APB02a" prova192
provar_sem 193 "com os incidentes ocultos na leitura" "APB03a" prova193
provar_sem 194 "com tarefa, mudança e resultado ocultos" "APB03b APB03f" prova194
provar_sem 195 "com o oculto no contexto do problema" "APB03c" prova195
provar_sem 196 "com texto restrito na prévia" "APB03e" prova196
provar_sem 197 "com o oculto na resolução" "APB04a APB04b PRB10b" prova197
provar_sem 198 "copiando o texto restrito no registro" "APB05a APB05b" prova198
provar_sem 199 "com categoria restrita no problema" "APB05c" prova199
provar_sem 200 "com mudança causada por problema" "APB06b" prova200
provar_sem 201 "sem o coordenador no banco" "APB07a APB07b APB07c APB07d APB07g APB07g2 APB07h" prova201
provar_sem 202 "sem o papel na leitura da configuração" "APB08a" prova202
provar_sem 203 "sem a demonstração na leitura da configuração" "APB08c" prova203
provar_sem 204 "sem o papel no congelamento" "APB09a MUD24" prova204
provar_sem 205 "com o perfil de demonstração configurando" "APB08d APB08e APB08f APB08g APB08h" prova205
provar_sem 206 "com congelamento encerrado alterável" "APB09c APB09c2" prova206
provar_sem 207 "sem a conferência de concorrência do modelo" "APB10a" prova207
provar_sem 208 "sem a trilha da configuração" "APB10b APB10c APB10d APB10e" prova208
provar_sem 209 "somando os serviços do congelamento" "APB09b2" prova209
provar_sem 270 "publicando artigo sem categoria" "APB12a" prova270
provar_sem 271 "decidindo pelo grupo novo" "APB07h" prova271
provar_sem 272 "sem o coordenador na transferência" "APB07g" prova272
provar_sem 273 "sem a sugestão ao incidente alheio" "APB04c PRB10b" prova273
provar_sem 274 "com problema restrito virando artigo" "APB13a APB13b" prova274
provar_sem 275 "com fim do congelamento no passado" "APB09e" prova275
provar_sem 276 "sem a trilha das tabelas filhas" "APB10c APB10d" prova276
provar_sem 277 "sem a versão do congelamento" "APB09d APB09d2" prova277
provar_sem 278 "com nome de pessoa real no perfil isolado" "APB02b" prova278
provar_sem 279 "sem o segundo fator" "APB01b APB01b2 APB08i APB08j APB08k APB08l" prova279

# R0024B-13 / PEND-590 (20270103100000): a tarefa filha exige atender o pai.
FILHA_EXIGE_O_PAI=20270103100000_exige_atender_o_pai_na_tarefa_filha.sql
prova340() {
  sem_linha "$1/$FILHA_EXIGE_O_PAI" '  with check (pai_id is null or privado.pode_abrir_filha(pai_id, lote_demo_id));' '  with check (true);'
}
prova341() { sem_linha "$1/$FILHA_EXIGE_O_PAI" '       and pai.lote_demo_id is not distinct from p_lote'; }
prova342() { sem_linha "$1/$FILHA_EXIGE_O_PAI" '            or privado.coordena_grupo(pai.grupo_atribuido_id)'; }
prova343() { sem_linha "$1/$FILHA_EXIGE_O_PAI" "            or privado.tem_papel('administrador'))" '            or false)'; }
prova344() {
  sem_linha "$1/$FILHA_EXIGE_O_PAI" \
    '    select pai.lote_demo_id into new.lote_demo_id from public.tarefas pai where pai.id = new.pai_id;' '    null;'
}
prova345() { sem_linha "$1/$FILHA_EXIGE_O_PAI" '  if privado.meu_lote_demo() is null then' '  if true then'; }
provar_sem 340 "sem exigir atender o pai" "TFL01a TFL01b TFL01c TFL02a TFL02c TFL03h TFL03k TFL05a TFL05b TFL05g" prova340
provar_sem 341 "sem o lote do pai" "TFL05b TFL05g" prova341
provar_sem 342 "sem o coordenador do grupo do pai" "TFL03f" prova342
provar_sem 343 "sem o administrador" "TFL03i" prova343
provar_sem 344 "sem herdar o lote do pai" "TFL05d TFL05e TFL05f" prova344
provar_sem 345 "herdando o lote também no perfil isolado" "TFL05b" prova345
# Spec 0024, leva B, entrega B1 (Provas 250 a 257, 328 a 331 e 338): as
# linhas de forma fixa do registro (20270104100000), da leitura de mudança
# recente (100100) e da tomada (100200). A 338 tira o vínculo entre lotes das
# duas cópias de privado.conferir_vinculo (com a da spec 0027): sem isso ela
# passaria no vazio.
AIB_REGISTRO="20270104100000_registrar_incidente_no_atendimento.sql"
AIB_MUDANCA="20270104100100_criar_leitura_de_mudanca_recente.sql"
AIB_TOMADA="20270104100200_assumir_de_outro.sql"
prova250() { ain_linha "$1/$AIB_REGISTRO" "    raise exception 'categoria sensível no registro' using errcode = '23514';" '    null;'; }
prova251() { ain_linha "$1/$AIB_REGISTRO" "    raise exception 'solicitante de outro lote no registro' using errcode = '23514';" '    null;'; }
prova252() {
  ain_linha "$1/$AIB_REGISTRO" '  exception when insufficient_privilege or check_violation or foreign_key_violation or no_data_found then' \
    '  exception when division_by_zero then'
}
prova253() {
  ain_linha "$1/$AIB_MUDANCA" "language plpgsql stable security invoker set search_path = '' -- ler_mudancas_recentes" \
    "language plpgsql stable security definer set search_path = '' -- ler_mudancas_recentes"
}
prova254() {
  ain_linha "$1/$AIB_MUDANCA" "      or (t.estado = 'fechada' and t.fechado_em >= now() - interval '48 hours'))" \
    "      or t.estado = 'fechada')"
}
prova255() { ain_linha "$1/$AIB_TOMADA" '   where p.id = old.responsavel_id and p.ativo; -- aviso ao substituído' '   where false;'; }
prova256() { ain_linha "$1/$AIB_TOMADA" '  if v.responsavel_id is distinct from p_responsavel_esperado then -- tomar_registro' '  if false then'; }
prova257() { ain_linha "$1/$AIB_TOMADA" '  if not privado.pessoa_no_grupo(v.grupo_atribuido_id, v_uid) then -- tomar_registro' '  if false then'; }
prova328() { ain_linha "$1/$AIB_REGISTRO" "    raise exception 'grupo de outro lote no registro' using errcode = '23514';" '    null;'; }
prova329() {
  ain_linha "$1/$AIB_REGISTRO" 'create trigger trg_tarefas_registro_guardar after insert on public.tarefas' \
    'create trigger trg_tarefas_registro_guardar before insert on public.tarefas'
}
prova330() { ain_linha "$1/$AIB_MUDANCA" '       and t.lote_demo_id is not distinct from v_lote -- lote da leitura' '        and true'; }
prova331() { ain_linha "$1/$AIB_REGISTRO" "    raise exception 'grupo de outro lote no incidente' using errcode = '23514';" '    null;'; }
prova338() {
  local arquivo
  for arquivo in 20261205150000_cria_transicoes_e_acoes_de_registro.sql 20261230100300_liga_problema_a_mudanca_causadora.sql; do
    ain_linha "$1/$arquivo" "    raise exception 'vínculo entre demonstração e registro real' using errcode = '23514';" '    null;' || return 1
  done
}
provar_sem 250 "sem a recusa da categoria sensível no registro" "AIB02a AIB02b" prova250
provar_sem 251 "sem a recusa do solicitante de outro lote" "AIB02c" prova251
provar_sem 252 "sem o bloco que preserva o incidente na causa" "AIB05b AIB05c AIB05d" prova252
provar_sem 253 "com a leitura de mudança recente como definer" "AIB04c" prova253
provar_sem 254 "sem a janela de 48 horas" "AIB04b" prova254
provar_sem 255 "sem o aviso ao responsável substituído" "AIB06b" prova255
provar_sem 256 "sem a conferência do responsável esperado" "AIB06a AIB06c AIB06e AIB18c AIB18d" prova256
provar_sem 257 "sem a conferência do grupo na tomada" "AIB06d" prova257
provar_sem 328 "sem a recusa do grupo de outro lote no registro" "AIB02d" prova328
provar_sem 329 "com a guarda do registro antes da RLS" "AIB02e T029b x029n" prova329
provar_sem 330 "sem o filtro de lote na mudança recente" "AIB04d" prova330
provar_sem 331 "sem a guarda do grupo no lote" "AIB02f" prova331
provar_sem 338 "sem o vínculo entre lotes recusado" "AIB05d AIB05e" prova338
# Correções da 0.32 (C32): filha sob pai encerrado (PEND-591), restritiva do
# lote nas leituras de problema (PEND-593) e versão nula (PEND-596). Linhas de
# forma fixa de 20270106100000 e 100100.
FILHA_PAI_ABERTO="20270106100000_recusa_filha_sob_pai_encerrado.sql"
RESTRITIVA='       and (not privado.perfil_demo_isolado() or privado.passa_restritiva_do_lote'
prova370() {
  sem_linha "$1/$FILHA_PAI_ABERTO" '              where pai.id = new.pai_id and privado.estado_terminal(pai.tipo, pai.estado)) then' \
    '              where false) then'
}
prova371() {
  sem_linha "$1/$FILHA_PAI_ABERTO" 'create trigger trg_tarefas_filha_pai_aberto after insert on public.tarefas' \
    'create trigger trg_tarefas_filha_pai_aberto before insert on public.tarefas'
}
prova372() { sem_linha "$1/$PRB_LOTE" "$RESTRITIVA(f.id)) -- tarefas"; }
prova373() {
  prova372 "$1" &&
    sem_linha "$1/$PRB_LOTE" '        and (g.lote_demo_id is not null or not (select privado.perfil_demo_isolado())) -- grupo de fora'
}
prova374() { sem_linha "$1/$PRB_LOTE" "$RESTRITIVA(i.id)) -- incidentes"; }
prova375() { sem_linha "$1/$PRB_LOTE" "$RESTRITIVA(c.id)) -- causadoras"; }
prova376() { sem_linha "$1/$PRB_LOTE" "$RESTRITIVA(c.id)) -- resolvem"; }
prova377() {
  sem_linha "$1/$PRB_LOTE" '       or (privado.perfil_demo_isolado() and not privado.passa_restritiva_do_lote(t.id)) then' \
    '       or false then'
}
prova378() { remover "$1" "$VERSAO_NULA"; }
provar_sem 370 "sem conferir o estado do pai no insert da filha" "C32a C32b C32c" prova370
provar_sem 371 "conferindo o pai antes da RLS" "C32d" prova371
provar_sem 372 "sem a restritiva do lote nas tarefas do problema" "APB02b C32m" prova372
provar_sem 373 "sem a restritiva nas tarefas nem no nome do grupo" "APB02b C32m C32n" prova373
provar_sem 374 "sem a restritiva do lote nos incidentes" "C32j" prova374
provar_sem 375 "sem a restritiva do lote nas mudanças causadoras" "C32k" prova375
provar_sem 376 "sem a restritiva do lote nas mudanças que resolvem" "C32l" prova376
provar_sem 377 "sem a restritiva do lote na prévia" "C32o" prova377
provar_sem 378 "com a versão nula passando" "C32q C32r C32s C32t C32u C32v C32w C32x" prova378

# Spec 0028, entrega C (pedido em nome; 220 a 222 e 229 da spec, 380 a 385 a
# mais). Linhas de forma fixa de 20270107100000 e 100200.
EM_NOME="20270107100200_cria_pedido_em_nome.sql"
QUEM_ABRIU="20270107100000_exclui_da_aprovacao_quem_abriu_em_nome.sql"
prova220() {
  sem_linha "$1/$EM_NOME" "  if not (privado.papeis_atuais() && array['agente', 'coordenador']::text[]) then -- busca de pessoas" '  if false then'
}
prova221() {
  sem_linha "$1/$EM_NOME" '                        and a.grupo_id = any (privado.grupos_de(p_solicitante))) then -- quem pode solicitar é o solicitante' \
    '                        and a.grupo_id = any (privado.meus_grupos())) then'
}
prova222() {
  sem_linha "$1/$QUEM_ABRIU" "          or (t.tipo = 'item_requisicao' and t.aberto_por_id = p_usuario_id) -- aberto em nome"
}
prova229() {
  sem_linha "$1/$EM_NOME" '      or p_lote is not distinct from (select p.lote_demo_id from public.perfis p where p.id = auth.uid()); -- lote do pedido em nome' '      or true;'
}
prova380() { sem_linha "$1/$QUEM_ABRIU" '    v_excluidos := v_excluidos || v_ritm.aberto_por_id; -- quem abriu em nome não aprova (D-7)' '    null;'; }
prova381() { remover "$1" "$REPASSE_EM_NOME"; }
prova382() {
  sem_linha "$1/$QUEM_ABRIU" '     or exists (select 1 from public.tarefas a where a.id = p_tarefa_id and a.aberto_por_id = v_uid and a.solicitante_id <> v_uid) -- quem abriu em nome não reabre'
}
prova383() {
  sem_linha "$1/$EM_NOME" "  if not (privado.papeis_atuais() && array['agente', 'coordenador']::text[]) then -- pedido em nome" '  if false then'
}
prova384() { sem_linha "$1/$EM_NOME" '  if v_benef = v_uid then' '  if false then'; }
prova385() {
  sem_linha "$1/$EM_NOME" "  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('submissao:' || v_uid::text, 60, 30, false) l; -- teto do pedido em nome" '  v_cabe := true;'
}
provar_sem 220 "sem o papel na busca de pessoas" "ARA22c ARA22f" prova220
provar_sem 221 "com quem pode solicitar avaliado pelo agente" "ARA12a ARA12b ARA12c ARA12d ARA13a ARA13h" prova221
provar_sem 222 "sem quem abriu em nome entre os envolvidos" "ARA14b" prova222
provar_sem 229 "sem o lote no pedido em nome" "ARA12b ARA12c ARA13g ARA22a ARA22g" prova229
provar_sem 380 "sem tirar da aprovação quem abriu em nome" "ARA14a ARA14d" prova380
provar_sem 381 "com o repasse devolvendo a quem abriu em nome" "ARA14d" prova381
provar_sem 382 "com quem abriu em nome reabrindo o item" "ARA14e" prova382
provar_sem 383 "sem o papel na submissão em nome" "ARA22e" prova383
provar_sem 384 "com quem abre como beneficiário" "ARA13c" prova384
provar_sem 385 "sem o teto de submissões do pedido em nome" "ARA22p" prova385

# Spec 0030, fase A (conta da pessoa, qa/banco/conta-da-pessoa.sql), com as
# provas da Emenda do G1, E8 (a 361 e a 362 de lá são a 357 e a 358 daqui: a
# faixa 360 a 369 ficou com a fase B).
CONTA_PERFIL="20270105100000_cria_perfil_e_preferencias_da_pessoa.sql"
CONTA_PREFS="20270105100100_cria_preferencias_de_notificacao.sql"
CONTA_DESPACHO="20270105100200_aplica_preferencias_no_despacho.sql"
prova350() {
  sem_linha "$1/$CONTA_PERFIL" 'revoke update (telefone, nome_exibicao, foto_caminho, fuso, pagina_inicial, painel_inicial, portal_inicial_id)' \
    'grant update (telefone, nome_exibicao, foto_caminho, fuso, pagina_inicial, painel_inicial, portal_inicial_id)' &&
    sem_linha "$1/$CONTA_PERFIL" '  on public.perfis from authenticated;' '  on public.perfis to authenticated;'
}
prova351() {
  sem_linha "$1/$CONTA_PERFIL" "      ) then 'nome_exibicao'" '      ) then null' &&
    sem_linha "$1/$CONTA_PERFIL" "      ) then 'telefone'" '      ) then null'
}
prova352() {
  sem_linha "$1/$CONTA_PERFIL" '    case when v_nome is distinct from v.nome_exibicao then v_nome end,' '    v_nome,' &&
    sem_linha "$1/$CONTA_PERFIL" '    case when v_fone is distinct from v.telefone then v_fone end);' '    v_fone);' &&
    sem_linha "$1/$CONTA_PREFS" '  elsif v_fuso is distinct from v.fuso and v_fuso is not null and not exists (' '  elsif v_fuso is not null and not exists ('
}
prova353() {
  sem_linha "$1/$CONTA_PERFIL" '  using (id = (select auth.uid()) and (select privado.usuario_ativo()))' '  using (id = (select auth.uid()))' &&
    sem_linha "$1/$CONTA_PERFIL" '  with check (id = (select auth.uid()) and (select privado.usuario_ativo()));' '  with check (id = (select auth.uid()));'
}
prova354() {
  local f
  for f in "$1/$CONTA_DESPACHO" "$1/20270114100800_confirma_criacao_ao_solicitante.sql"; do
    sem_linha "$f" "      if exists (select 1 from privado.preferencias_notificacao n where n.usuario_id = d.uid and n.evento = e.tipo_evento and n.canal = 'email')" \
      '      if false' || return 1
  done
}
prova355() {
  local f
  for f in "$1/$CONTA_DESPACHO" "$1/20270114100800_confirma_criacao_ao_solicitante.sql"; do
    sem_linha "$f" '         and not (d.uid is not distinct from t.solicitante_id and privado.aviso_do_proprio_pedido(t.tipo, e.tipo_evento, e.dados)) then -- preferencia' \
      '         then -- preferencia' || return 1
  done
}
prova356() {
  local guarda="  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta" arquivo n=0
  for arquivo in "$1/$CONTA_PERFIL" "$1/$CONTA_PREFS"; do
    n=$((n + $(grep -cxF -- "$guarda" "$arquivo")))
    sed -i 's/^  if auth\.uid() is null or not privado\.usuario_ativo() or not privado\.mfa_satisfeito() then -- conta$/  if false then/' "$arquivo"
    ! grep -qxF -- "$guarda" "$arquivo" || return 1
  done
  [ "$n" -eq 6 ]
}
prova357() {
  sem_linha "$1/$CONTA_PREFS" "                                                    'aprovacao_decidida', 'sla_alerta', 'sla_violado'))," \
    "                                                    'aprovacao_decidida', 'sla_alerta', 'sla_violado', 'aprovacao_solicitada')),"
}
prova358() {
  cat >"$1/29991231235959_sabotagem_sem_gatilho_das_preferencias.sql" <<'SQL'
drop trigger trg_perfis_apagar_preferencias on public.perfis;
SQL
  [ -f "$1/29991231235959_sabotagem_sem_gatilho_das_preferencias.sql" ]
}
provar_sem 350 "sem o revoke das colunas do perfil" "CDP03a CDP03c" prova350
provar_sem 351 "sem a regra do nome e do telefone" "CDP02c CDP02e" prova351
provar_sem 352 "conferindo o campo que não mudou" "CDP04a CDP04b CDP04c" prova352
provar_sem 353 "sem a conta ativa na política do próprio perfil" "CDP03b" prova353
provar_sem 354 "sem a preferência no despacho" "CDP07b CDP07c" prova354
provar_sem 355 "sem a exceção do solicitante" "CDP09a CDP09b" prova355
provar_sem 356 "sem a guarda comum da conta" "CDP01a CDP01b CDP01c CDP01d CDP01e CDP01f CDP05a CDP05b" prova356
provar_sem 357 "com aprovacao_solicitada no check das preferências" "CDP08b" prova357
provar_sem 358 "sem o gatilho da anonimização" "CDP10b" prova358

# Spec 0030, fase B (conta: acessos e troca de senha própria).
CONTA_ACESSOS="20270105200000_cria_acessos_e_troca_de_senha_propria.sql"
prova360() {
  sem_linha "$1/$CONTA_ACESSOS" 'revoke execute on function privado.registrar_acesso(uuid, uuid, text, text, cidr) from public, anon, authenticated, service_role;' \
    'grant execute on function privado.registrar_acesso(uuid, uuid, text, text, cidr) to authenticated, anon;'
}
prova361() {
  sed -i '/ -- mascara$/s/check (.*), -- mascara$/check (true), -- mascara/' "$1/$CONTA_ACESSOS"
  grep -q 'check (true), -- mascara' "$1/$CONTA_ACESSOS"
}
prova362() {
  sem_linha "$1/$CONTA_ACESSOS" '  for each row when (new.anonimizado_em is not null) execute function privado.apagar_acessos_do_anonimizado();' \
    '  for each row when (false) execute function privado.apagar_acessos_do_anonimizado();'
}
prova363() { sem_linha "$1/$CONTA_ACESSOS" '  if v_anterior = v_atual then -- senha igual' '  if false then -- senha igual'; }
prova364() { sem_linha "$1/$CONTA_ACESSOS" '  if v_pendente then -- troca pendente' '  if false then -- troca pendente'; }
prova365() {
  sed -i 's/^\( *and a\.criado_em > now() - interval .30 days.\) -- trinta dias$/               and true -- trinta dias/' "$1/$CONTA_ACESSOS"
  [ "$(grep -c 'and true -- trinta dias' "$1/$CONTA_ACESSOS")" -eq 2 ]
}
prova366() {
  sed -i 's/^  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- conta$/  if auth.uid() is null then -- conta/' "$1/$CONTA_ACESSOS"
  [ "$(grep -c 'if auth.uid() is null then -- conta' "$1/$CONTA_ACESSOS")" -eq 3 ]
}
prova367() {
  sed -i 's/^\( *where a\.usuario_id = v_uid\) -- meus acessos$/             where true -- meus acessos/' "$1/$CONTA_ACESSOS"
  [ "$(grep -c 'where true -- meus acessos' "$1/$CONTA_ACESSOS")" -eq 2 ]
}
prova368() {
  sem_linha "$1/$CONTA_ACESSOS" '                   and (v_corte is null or v.created_at > v_corte) -- viva depois do corte' \
    '                   and true -- viva depois do corte'
}
provar_sem 360 "com a gravação de acesso executável pela sessão" "CSG13a CSG13d CSG13i PRV12c PRV12d" prova360
provar_sem 361 "sem a máscara da rede" "CSG14a CSG14b CSG14c" prova361
provar_sem 362 "sem o gatilho da anonimização nos acessos" "CSG10s1" prova362
provar_sem 363 "sem a conferência do resumo da senha" "CSG15a CSG15b" prova363
provar_sem 364 "sem a recusa com troca pendente" "CSG16a CSG16b" prova364
provar_sem 365 "sem o filtro de 30 dias na leitura" "CSG12a" prova365
provar_sem 366 "sem a guarda comum das RPCs da conta" "CSG13f1 CSG13f2 CSG13f3 CSG13g1 CSG13g2 CSG13g3 CSG13h1 CSG13h2 CSG13h3" prova366
provar_sem 367 "sem o filtro da pessoa nos acessos" "CSG11a CSG11c" prova367
provar_sem 368 "sem o corte de sessões na lista" "CSG12h" prova368

# Spec 0030, fase C (o sino): cada prova tira ou troca as linhas marcadas das
# migrações 20270105300000 e 300100 e espera as verificações CSN que caem.
SINO="20270105300000_cria_leituras_de_notificacoes.sql"
SINO_POLITICAS="20270105300100_restringe_leitura_de_notificacoes.sql"
# Tira (ou troca) toda linha do arquivo que termina na marca.
sino_marca() {
  local arquivo="$1" marca="$2" nova="${3:-}" linha achou=0
  while IFS= read -r linha; do
    sem_linha "$arquivo" "$linha" "$nova" || return 1
    achou=1
  done < <(grep -e "-- $marca\$" "$arquivo" | LC_ALL=C sort -u)
  [ "$achou" = 1 ]
}
prova390() { sino_marca "$1/$SINO" 'visivel'; }
prova391() { sino_marca "$1/$SINO" 'interno'; }
prova392() { sino_marca "$1/$SINO" 'dono'; }
prova393() { sino_marca "$1/$SINO" 'demonstracao'; }
prova394() { sino_marca "$1/$SINO_POLITICAS" 'visivel'; }
prova395() { sino_marca "$1/$SINO" 'sensivel'; }
prova396() { sino_marca "$1/$SINO" 'gravar interna'; }
prova397() { sino_marca "$1/$SINO_POLITICAS" 'sessao'; }
prova398() { sino_marca "$1/$SINO_POLITICAS" 'interno'; }
prova399() { sino_marca "$1/$SINO" 'atende 2'; }
prova480() { sino_marca "$1/$SINO" 'atende 3'; }
prova481() { sino_marca "$1/$SINO" 'conta' '  if auth.uid() is null then'; }
provar_sem 390 "sem a visibilidade nas funções do sino" "CSN18a CSN18b CSN18c CSN20a CSN20b" prova390
provar_sem 391 "sem a leitura interna nas funções do sino" "CSN19a CSN19b" prova391
provar_sem 392 "sem o dono nas funções do sino" "CSN17a CSN17b CSN17c CSN17d CSN18a CSN18b CSN19a CSN19b CSN20a CSN20b CSN20c CSN22a CSN22b" prova392
provar_sem 393 "sem a restritiva de demonstração no sino" "CSN20a CSN20b CSN23a" prova393
provar_sem 394 "sem a visibilidade nas políticas dos avisos" "CSN20a CSN20b CSN21" prova394
provar_sem 395 "sem a trava do sensível no sino" "CSN18a CSN18b CSN18c CSN23a" prova395
provar_sem 396 "sem gravar o aviso interno no despacho" "CSN19b" prova396
provar_sem 397 "sem a sessão ativa nas políticas dos avisos" "CSN25a CSN25b" prova397
provar_sem 398 "sem a leitura interna nas políticas dos avisos" "CSN26" prova398
provar_sem 399 "com o destino do registro para quem não atende" "CSN24h2" prova399
provar_sem 480 "com o destino do incidente para quem não atende" "CSN24d CSN24h1 CSN24h3" prova480
provar_sem 481 "sem a guarda de conta e segundo fator no sino" "CSN27b CSN27c CSN27d" prova481
# Spec 0034, entrega A (identificação, trilha e base legal): 460 a 462 e 490
# a 492. Linhas de forma fixa de 20270113100000.
IDENT="20270113100000_cria_identificacao_da_instalacao.sql"
prova460() { sem_linha "$1/$IDENT" '  perform privado.exigir_consulta_de_pessoas();' '  null;'; }
prova461() { sem_linha "$1/$IDENT" '  if i.go_live_concluido_em is not null and v[2] is null then' '  if false then'; }
prova462() { remover "$1" "20270113100300_revoga_leitura_direta_da_trilha.sql"; }
prova490() {
  sem_linha "$1/$IDENT" '  perform privado.exigir_administrador_aal2();' '  perform privado.entrar_na_administracao(null);'
}
prova491() { remover "$1" "20270113100400_oculta_quem_confirmou_a_base_legal.sql"; }
prova492() {
  sem_linha "$1/$IDENT" '  if privado.texto_de_identificacao_invalido(concat(p_nome_empresa, p_dpo_nome, p_dpo_email)) then' '  if false then'
}
provar_sem 460 "sem a guarda da leitura da identificação" "ADG02c ADG02e ADG02f" prova460
provar_sem 461 "com o encarregado apagável depois do go-live" "ADG03b" prova461
provar_sem 462 "com a sessão lendo a trilha direto" "ADG04a ADG04b ADG04c" prova462
provar_sem 490 "sem o aal2 na gravação da identificação" "ADG02d" prova490
provar_sem 491 "com quem confirmou a base legal legível" "ADG05a ADG05b" prova491
provar_sem 492 "sem a recusa de caractere de controle" "ADG01c ADG01f" prova492
# Spec 0033, emenda 1: correção do relógio de SLA. Linhas de forma fixa de
# 20270112100200 e 100500.
RELOGIO_PAUSA="20270112100200_retoma_relogio_pausado.sql"
prova446() {
  sem_linha "$1/$RELOGIO_PAUSA" '        elsif not v_pausa_novo and r.pausado_desde is not null then' \
    '        elsif not v_pausa_novo and r.pausado_desde is not null and old.estado = any (r.estados_pausa) and coalesce((select m.pausa_sla from public.motivos_espera m where m.codigo = old.motivo_espera), true) then'
}
prova449() {
  sem_linha "$1/$RELOGIO_PAUSA" '        if v_pausa_novo and r.pausado_desde is null then' \
    '        if v_pausa_novo and r.pausado_desde is null and not (old.estado = any (r.estados_pausa) and coalesce((select m.pausa_sla from public.motivos_espera m where m.codigo = old.motivo_espera), true)) then'
}
prova450() {
  sem_linha "$1/$RELOGIO_PAUSA" "          or (new.tipo = 'problema' and old.estado = 'novo' and new.estado <> 'novo')) then" \
    '          or false) then'
}
prova451() {
  sem_linha "$1/20270112100500_nao_avalia_relogio_marcado.sql" '       and not rl.precisa_recalculo' '       and true' &&
    sem_linha "$1/$SLA_ISOLADO" '       and not rl.precisa_recalculo' '       and true'
}
# PEND-605: cópia vigente de privado.avaliar_slas, com cada relógio isolado.
SLA_ISOLADO="20270114100000_isola_relogio_com_falha.sql"
prova493() {
  sem_linha "$1/$SLA_ISOLADO" '    exception when others then -- isola o recalculo' "    exception when sqlstate 'XX999' then" &&
    sem_linha "$1/$SLA_ISOLADO" '    exception when others then -- isola o marco' "    exception when sqlstate 'XX999' then"
}
provar_sem 446 "com a retomada pelo motivo antigo" "APS05a" prova446
provar_sem 449 "com a pausa pelo motivo antigo" "APS05b" prova449
provar_sem 450 "sem cumprir a resposta do problema ao sair de novo" "APS08a" prova450
provar_sem 451 "com o marco de relógio marcado avaliado" "APS09a APS09b" prova451
provar_sem 493 "sem isolar o relógio com erro na etapa de SLA" "APS17a APS17c" prova493
# PEND-421: cópia vigente das conferências de acesso (passa_trava_sensivel em plpgsql).
ACESSO_ACELERADO="20270114100100_acelera_conferencias_de_acesso.sql"
prova494() { sem_linha "$1/$ACESSO_ACELERADO" '    or v.grupo_restrito_id = any (v_diretos)'; }
provar_sem 494 "sem o grupo restrito na trava do sensível acelerada" "ACO33b CSN23a" prova494
# Spec 0033, emenda 2: autenticação da administração (20270112100300).
AUTENTICACAO_ADM="20270112100300_cria_rpcs_de_autenticacao_da_administracao.sql"
prova442() {
  sem_linha "$1/$AUTENTICACAO_ADM" '  perform privado.entrar_na_administracao(null);' &&
    sem_linha "$1/$AUTENTICACAO_ADM" '  perform privado.entrar_na_administracao(p_id_correlacao);'
}
prova447() { sem_linha "$1/$AUTENTICACAO_ADM" '  perform privado.exigir_reautenticacao();'; }
prova457() {
  sem_linha "$1/$AUTENTICACAO_ADM" "     or not (p_papeis <@ array['solicitante', 'agente', 'coordenador', 'gestor_de_mudancas', 'administrador', 'auditor']::text[])"
}
provar_sem 442 "sem a guarda na autenticação da administração" "APS01a APS01b APS01c APS01d" prova442
provar_sem 447 "sem a reautenticação no MFA" "APS06a APS06b" prova447
provar_sem 457 "sem a lista de papéis no MFA" "APS06c" prova457

# Spec 0033, emenda 3: SLA e calendários da administração (20270112100100).
SLA_ADM="20270112100100_cria_rpcs_de_sla_da_administracao.sql"
prova440() { sem_linha "$1/$SLA_ADM" '  perform privado.entrar_na_administracao(null); -- leitura de sla'; }
prova441() {
  [ "$(grep -cxF -- '  perform privado.entrar_na_administracao(p_id_correlacao); -- gravacao de sla' "$1/$SLA_ADM")" = 3 ] &&
    sem_linha "$1/$SLA_ADM" '  perform privado.entrar_na_administracao(p_id_correlacao); -- gravacao de sla'
}
prova443() {
  sem_linha "$1/$SLA_ADM" '  elsif v_mudou and exists (select 1 from public.relogios_sla r where r.definicao_sla_id = p_id) then -- versiona' '  elsif false then'
}
prova444() { sem_linha "$1/$SLA_ADM" "    raise exception 'calendário sem expediente' using errcode = '23514'; -- sem faixa" '    null;'; }
prova445() {
  sem_linha "$1/$SLA_ADM" '    v_tempo := v.fuso is distinct from v_fuso or v.vinte_quatro_sete is distinct from v_247; -- marca por fuso' '    null;'
}
prova448() { sem_linha "$1/$SLA_ADM" "    raise exception 'já existem definições' using errcode = '23505'; -- segunda carga" '    null;'; }
prova452() {
  sem_linha "$1/$SLA_ADM" '     where r.concluido_em is null -- remarca todos' '     where r.concluido_em is null and not r.precisa_recalculo'
}
prova453() { sem_linha "$1/$SLA_ADM" '      perform privado.somar_minutos_uteis(v_id, now(), v_meta); -- capacidade do calendario' '      null;'; }
prova454() {
  sem_linha "$1/$SLA_ADM" '    perform privado.somar_minutos_uteis(v_calendario, now(), v_minutos); -- capacidade da definicao' '    null;'
}
prova455() {
  sem_linha "$1/$SLA_ADM" "      raise exception 'definição substituída' using errcode = '40001'; -- versao substituida" '      null;' &&
    sem_linha "$1/$SLA_ADM" "    raise exception 'chave repetida' using errcode = '23505'; -- chave repetida" '    null;'
}
prova456() { sem_linha "$1/$SLA_ADM" '  perform pg_advisory_xact_lock(21033, 1); -- trava do sla: carga'; }
prova458() {
  sem_linha "$1/$SLA_ADM" '    select d.duracao_minutos into new.meta_minutos from public.definicoes_sla d where d.id = new.definicao_sla_id for key share;' \
    '    select d.duracao_minutos into new.meta_minutos from public.definicoes_sla d where d.id = new.definicao_sla_id;'
}
provar_sem 440 "sem a guarda da leitura de SLA" "APS01e APS01i" prova440
provar_sem 441 "sem a guarda nas três gravações de SLA" "APS01f APS01g APS01h" prova441
provar_sem 443 "sem o versionamento da definição" "APS03a APS03b APS03c APS13a" prova443
provar_sem 444 "sem a recusa de calendário sem faixa" "APS04a" prova444
provar_sem 445 "sem a marca de recálculo por fuso" "APS04f APS10" prova445
provar_sem 448 "sem a recusa da segunda carga" "APS02c" prova448
provar_sem 452 "remarca só o que não está marcado" "APS10" prova452
provar_sem 453 "sem a prova de capacidade no calendário" "APS11" prova453
provar_sem 454 "sem a prova de capacidade na definição" "APS12" prova454
provar_sem 455 "sem a recusa de chave repetida e de versão substituída" "APS13a APS13b" prova455
provar_sem 456 "sem a trava das gravações de SLA" "APS14" prova456
provar_sem 458 "meta lida sem a trava da definição" "APS16" prova458

# Spec 0032 (entrega A): as provas da seção 3 de
# docs/09-seguranca/revisao-spec-0032.md. As linhas trocadas terminam com o
# comentário que a prova procura (sino_marca): mantenha a marca no fim delas.
CAT_DEFINICAO="20270111100000_amplia_catalogo_para_administracao.sql"
CAT_LEITURAS="20270111100100_cria_leituras_da_administracao_do_catalogo.sql"
CAT_ITENS="20270111100200_cria_escrita_de_itens_e_formularios.sql"
CAT_RESTO="20270111100300_cria_escrita_de_aprovacoes_modelos_e_portais.sql"
cat_marca() {
  local pasta="$1" marca="$2" nova="${3:-}" arquivo achou=0
  shift 3
  for arquivo in "$@"; do
    if grep -qe "-- $marca\$" "$pasta/$arquivo"; then
      sino_marca "$pasta/$arquivo" "$marca" "$nova" || return 1
      achou=1
    fi
  done
  [ "$achou" = 1 ]
}
prova420() {
  local n
  for n in ler_catalogo_da_administracao ler_item_da_administracao ler_modelos_de_tarefas_da_administracao ler_portais_da_administracao; do
    cat_marca "$1" "$n" '' "$CAT_LEITURAS" || return 1
  done
}
prova421() {
  local n
  for n in salvar_item_do_catalogo publicar_item_do_catalogo salvar_rascunho_do_formulario publicar_formulario_do_item; do
    cat_marca "$1" "$n" '' "$CAT_ITENS" || return 1
  done
}
prova422() {
  local n
  cat_marca "$1" salvar_categoria_do_catalogo '' "$CAT_ITENS" && cat_marca "$1" mover_categoria_do_catalogo '' "$CAT_ITENS" || return 1
  for n in salvar_aprovacoes_do_item salvar_modelo_de_tarefas salvar_portal; do
    cat_marca "$1" "$n" '' "$CAT_RESTO" || return 1
  done
}
prova423() {
  cat_marca "$1" 'publico restrito' '    if false then' "$CAT_ITENS" &&
    cat_marca "$1" 'vitrine sem quem ve' '                    );' "$CAT_DEFINICAO"
}
prova424() { cat_marca "$1" 'confirma publico' '  if false then' "$CAT_ITENS" "$CAT_RESTO"; }
prova425() { cat_marca "$1" 'versao do pai' '  if false then' "$CAT_ITENS" "$CAT_RESTO"; }
prova426() { cat_marca "$1" 'valida a definicao' '  if false then' "$CAT_ITENS"; }
prova427() {
  cat_marca "$1" 'variavel anterior' '    if false then' "$CAT_DEFINICAO" &&
    cat_marca "$1" 'exige valor' '    if false then' "$CAT_DEFINICAO"
}
prova428() { cat_marca "$1" 'faixa da validacao' '    if false then' "$CAT_DEFINICAO"; }
prova429() { cat_marca "$1" 'requisitos para publicar' '    null,' "$CAT_ITENS"; }
prova430() { cat_marca "$1" 'recusa do nivel' '    if false then' "$CAT_RESTO"; }
prova431() { cat_marca "$1" 'lote igual' '  if false then' "$CAT_ITENS" "$CAT_RESTO"; }
prova432() { cat_marca "$1" 'revalida' '  if false then' "$CAT_ITENS"; }
prova433() {
  cat_marca "$1" 'portal padrao' '  if false then' "$CAT_RESTO" &&
    cat_marca "$1" 'grupos vazio' '  if false then' "$CAT_ITENS" "$CAT_RESTO" &&
    cat_marca "$1" 'confirma todos' '  if false then' "$CAT_ITENS" "$CAT_RESTO"
}
prova434() { cat_marca "$1" 'chaves do item' '' "$CAT_ITENS" && cat_marca "$1" 'chaves do portal' '' "$CAT_RESTO"; }
prova435() {
  cat >"$1/29991231235959_sabotagem_catalogo_para_anon.sql" <<'SQL'
grant execute on function public.ler_catalogo_da_administracao(text, text, bigint, integer) to anon;
SQL
  [ -f "$1/29991231235959_sabotagem_catalogo_para_anon.sql" ]
}
prova436() { cat_marca "$1" 'portal derivado' '' "$CAT_ITENS"; }
prova437() { cat_marca "$1" 'trilha' '' "$CAT_ITENS" "$CAT_RESTO" && cat_marca "$1" 'limpa sensivel' '    null;' "$CAT_ITENS"; }
provar_sem 420 "sem a guarda das leituras do catálogo" "ADC02a ADC02b ADC02c ADC02d ADC11c" prova420
provar_sem 421 "sem a guarda de item, publicação e formulário" "ADC02e ADC02f ADC02g ADC02h" prova421
provar_sem 422 "sem a guarda de categoria, aprovações, modelo e portal" "ADC02i ADC02j ADC02k ADC02l ADC02m" prova422
provar_sem 423 "público com quem vê restrito" "ADC02p ADC04a" prova423
provar_sem 424 "sem a confirmação do público" "ADC05c ADC05d ADC10a" prova424
provar_sem 425 "sem a versão do pai" "ADC03b ADC06a ADC08b ADC10b" prova425
provar_sem 426 "publica definição inválida" "ADC06b" prova426
provar_sem 427 "sem a variável anterior e o valor exigido" "ADC01a" prova427
provar_sem 428 "sem as faixas da validação" "ADC01a" prova428
provar_sem 429 "publica sem versão e sem grupo padrão" "ADC05a ADC05b" prova429
provar_sem 430 "sem as recusas dos níveis e da etapa" "ADC07a ADC07b ADC07c ADC07d ADC08c" prova430
provar_sem 431 "sem o lote igual" "ADC11a ADC11b" prova431
provar_sem 432 "sem a revalidação do item publicado" "ADC05e" prova432
provar_sem 433 "sem o portal padrão, o grupo vazio e a confirmação de todos" "ADC04b ADC04e ADC10e ADC10f ADC10g" prova433
provar_sem 434 "sem a lista fechada de chaves" "ADC04c ADC10c" prova434
provar_sem 435 "leitura do catálogo para anon" "ADC02z" prova435
provar_sem 436 "sem o portal derivado" "ADC04d" prova436
provar_sem 437 "sem a trilha e a limpeza da lista sensível" "ADC04f ADC12a ADC12b ADC12c ADC12d ADC12e" prova437

# Spec 0031 (G1, C6): uma linha por prova, com a verificação que espera.
EST_CONTA="20270110100000_cria_contagem_de_uso_de_categorias.sql"
EST_FIX="20270110100100_corrige_grupos_estrutura_e_explicacao.sql"
prova400() { cat_marca "$1" contar_uso_de_categorias '' "$EST_CONTA"; }
prova401() {
  cat_marca "$1" 'revoke da contagem' 'grant execute on function public.contar_uso_de_categorias() to anon, service_role;' "$EST_CONTA"
}
prova402() { cat_marca "$1" 'registro sensivel fora' '' "$EST_CONTA"; }
prova403() { cat_marca "$1" 'categoria sensivel fora' '' "$EST_CONTA"; }
prova404() { cat_marca "$1" 'recusa do sensivel' '  if false then' "$EST_FIX"; }
prova405() { cat_marca "$1" 'omite item sensivel' '' "$EST_FIX"; }
prova406() { cat_marca "$1" 'trilha da explicacao' '' "$EST_FIX"; }
prova407() { cat_marca "$1" 'lote do membro' '  if false then' "$EST_FIX"; }
prova408() { cat_marca "$1" 'lote do convite' '  if false then' "$EST_FIX"; }
prova409() { cat_marca "$1" 'lote da categoria' '  if false then' "$EST_FIX"; }
prova410() { cat_marca "$1" 'lote do pai' '  if false then' "$EST_FIX"; }
prova411() { cat_marca "$1" 'lote do grupo do servico' '  if false then' "$EST_FIX"; }
prova412() { cat_marca "$1" 'lote do dono do servico' '  if false then' "$EST_FIX"; }
prova413() { cat_marca "$1" 'grupo sensivel no aviso' '  if v_novo and v_grupo.restrito then' "$EST_FIX"; }
prova414() { cat_marca "$1" 'administradores sem coordenador' '    if false then' "$EST_FIX"; }
prova415() { cat_marca "$1" 'origem categoria' '' "$EST_FIX"; }
prova416() { cat_marca "$1" 'origem item' '' "$EST_FIX"; }
prova417() { cat_marca "$1" 'origem lista' '' "$EST_FIX"; }
prova418() { cat_marca "$1" 'origem registro' '' "$EST_FIX"; }
prova419() { cat_marca "$1" 'origem lista do registro' '' "$EST_FIX"; }
provar_sem 400 "sem a guarda da contagem de uso" "AES02d AES02e AES02f" prova400
provar_sem 401 "contagem de uso para anon" "AES02a AES02b" prova401
provar_sem 402 "contagem com o registro sensível" "AES01a AES03a" prova402
provar_sem 403 "contagem com a categoria sensível" "AES03b" prova403
provar_sem 404 "explicação do registro sensível sem a trava" "AES05a" prova404
provar_sem 405 "explicação com o item sensível da REQ comum" "AES05c" prova405
provar_sem 406 "explicação sem a trilha" "AES05e" prova406
provar_sem 407 "membro de outro lote" "AES06a AES06b" prova407
provar_sem 408 "grupo do lote no convite" "AES06d" prova408
provar_sem 409 "categoria sensível com grupo do lote" "AES06g" prova409
provar_sem 410 "grupo pai do lote" "AES06e" prova410
provar_sem 411 "serviço com grupo do lote" "AES06i" prova411
provar_sem 412 "serviço com dono do lote" "AES06j" prova412
provar_sem 413 "aviso só pela marca Restrito" "AES07b AES07c AES07d AES07e AES07f" prova413
provar_sem 414 "aviso sem os administradores quando falta coordenador" "AES07b AES07c AES07d AES07e AES07f" prova414
provar_sem 415 "aviso sem a categoria sensível" "AES07b" prova415
provar_sem 416 "aviso sem o item sensível" "AES07c" prova416
provar_sem 417 "aviso sem a lista sensível do item" "AES07d" prova417
provar_sem 418 "aviso sem o registro sensível" "AES07e" prova418
provar_sem 419 "aviso sem a lista sensível do registro" "AES07f" prova419

# Spec 0024, entrega B2 (seção 17): prioridade, escalonamento e incidente
# grave (20270114100200 a 100400). Os números seguem a tabela da spec; as
# verificações de sessão das seis funções são AIB19 (a spec as chama AIB17c
# a AIB17i; a B1 já usou AIB17c e AIB17d).
AIB_PRIORIDADE=20270114100200_ajustar_prioridade.sql
AIB_ESCALAR=20270114100300_escalar_registro.sql
prova258() { ain_linha "$1/$AIB_PRIORIDADE" '  if not privado.coordena_grupo(v.grupo_atribuido_id) then -- prioridade' '  if false then'; }
prova259() { ain_linha "$1/$AIB_PRIORIDADE" "    raise exception 'prioridade ajustada só muda pela função' using errcode = '23514';" '    null;'; }
prova260() { ain_linha "$1/$AIB_PRIORIDADE" '    v_nova := least(v_matriz, coalesce(v.piso_de_prioridade, v_matriz)); -- piso' '    v_nova := v_matriz;'; }
prova261() {
  ain_linha "$1/$AIB_ESCALAR" '  if not (privado.pessoa_no_grupo(v.grupo_atribuido_id, v_uid) or privado.coordena_grupo(v.grupo_atribuido_id)) then -- escalar' '  if false then'
}
prova262() {
  ain_linha "$1/$AIB_ESCALAR" "  select l.cabe into v_cabe from privado.reservar_tentativa_de_limite('escalar:' || v_uid::text, 3600, 10, false) l;" '  v_cabe := true;'
}
prova263() { ain_linha "$1/$AIB_GRAVE" "      raise exception 'gravidade só pela função' using errcode = '42501';" '      null;'; }
prova264() { ain_linha "$1/$AIB_PRIORIDADE" '  update public.tarefas set piso_de_prioridade = v.piso_de_prioridade where id = v.id; -- repõe o piso' '  null;'; }
prova265() { ain_linha "$1/$AIB_GRAVE" '  if not privado.coordena_grupo(v.grupo_atribuido_id) then -- grave' '  if false then'; }
prova266() { ain_linha "$1/$AIB_GRAVE" "  if p_grave and v.prioridade not in ('P1', 'P2') then -- faixa para declarar" '  if false then'; }
prova267() { ain_linha "$1/$AIB_GRAVE" '  if i.incidente_grave and not i.sem_analise_de_causa and not exists (' '  if false and not exists ('; }
prova268() { ain_linha "$1/$AIB_GRAVE" '  if i.incidente_grave = p_grave then -- mesmo valor' '  if false then'; }
prova269() {
  local a='  if auth.uid() is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() or not privado.eh_atendente() then'
  local b='  if auth.uid() is null or not privado.usuario_ativo() or not privado.eh_atendente() then'
  ain_linha "$1/$AIB_PRIORIDADE" "$a" "$b" && ain_linha "$1/$AIB_ESCALAR" "$a" "$b" && ain_linha "$1/$AIB_GRAVE" "$a" "$b"
}
prova318() { ain_linha "$1/$AIB_ESCALAR" '    if v.sensivel then -- funcional' '    if false then'; }
prova320() {
  ain_linha "$1/$AIB_ESCALAR" '  for select to authenticated using (privado.pode_ler_interno(tarefa_id)); -- escalonamentos_select' '  for select to authenticated using (true);'
}
prova321() {
  ain_linha "$1/$AIB_ESCALAR" '  as restrictive for all to authenticated using (privado.mfa_satisfeito()); -- escalonamentos_mfa' '  as restrictive for all to authenticated using (true);'
}
prova323() { ain_linha "$1/$AIB_GRAVE" '    update public.incidentes set sem_analise_de_causa = false where id = new.id; -- reabertura' '    null;'; }
prova324() { ain_linha "$1/$AIB_PRIORIDADE" '    new.prioridade_ajustada := false; new.motivo_ajuste_prioridade := null; -- fora da sessão' '    null;'; }
prova325() { ain_linha "$1/$AIB_ESCALAR" '       and p.id <> v_uid -- hierárquico: sem o autor' '       and true'; }
prova326() { ain_linha "$1/$AIB_ESCALAR" '       and p.lote_demo_id is not distinct from v.lote_demo_id -- hierárquico: lote' '       and true'; }
prova327() { ain_linha "$1/$AIB_GRAVE" '       and p.lote_demo_id is not distinct from v.lote_demo_id -- grave: lote' '       and true'; }
prova332() { ain_linha "$1/$AIB_GRAVE" "      raise exception 'justificativa só pela função' using errcode = '42501';" '      null;'; }
prova333() { ain_linha "$1/$AIB_GRAVE" "  if not p_grave and v.prioridade = 'P1' then -- faixa para retirar" '  if false then'; }
prova334() {
  local a="  if v.estado not in ('novo', 'em_atendimento', 'em_espera') then -- estado"
  ain_linha "$1/$AIB_PRIORIDADE" "$a" '  if false then' && ain_linha "$1/$AIB_ESCALAR" "$a" '  if false then' &&
    ain_linha "$1/$AIB_GRAVE" "$a" '  if false then'
}
prova335() { ain_linha "$1/$AIB_ESCALAR" "         and privado.nivel_grupo_tipo(g.id, 'incidente') >= 2 -- destino: atende" '         and true'; }
prova336() { ain_linha "$1/$AIB_ESCALAR" "         and g.finalidade = 'atendimento' -- destino: finalidade" '         and true'; }
prova337() { ain_linha "$1/$AIB_ESCALAR" '         and (v_dedicada or g.lote_demo_id is not distinct from v.lote_demo_id) -- destino: lote' '         and true'; }
provar_sem 258 "sem a coordenação no ajuste de prioridade" "AIB07b AIB07c" prova258
provar_sem 259 "com a prioridade ajustada mudável pela sessão" "AIB08a" prova259
provar_sem 260 "sem o piso no impacto e urgência" "AIB09c" prova260
provar_sem 261 "sem o grupo de quem escala" "AIB11a" prova261
provar_sem 262 "sem o limite de escalonamentos" "AIB10f" prova262
provar_sem 263 "com a gravidade gravável pela sessão" "AIB14c" prova263
provar_sem 264 "sem repor o piso" "AIB09d" prova264
provar_sem 265 "sem a coordenação no incidente grave" "AIB14a AIB16b" prova265
provar_sem 266 "sem a faixa para declarar grave" "AIB14b" prova266
provar_sem 267 "sem o problema exigido do grave" "AIB16a AIB16d AIC17a" prova267
provar_sem 268 "declarando grave duas vezes" "AIB15b" prova268
provar_sem 269 "sem o segundo fator nas seis funções" "AIB19c AIB19d AIB19e AIB19f AIB19g AIB19h" prova269
provar_sem 318 "com escalonamento funcional do sensível" "AIB10b" prova318
provar_sem 320 "com os escalonamentos legíveis por todos" "AIB11c" prova320
provar_sem 321 "com os escalonamentos sem o segundo fator" "AIB11d" prova321
provar_sem 323 "sem zerar a justificativa na reabertura" "AIB16d" prova323
provar_sem 324 "sem soltar o ajuste na escrita do dono" "AIB08b" prova324
provar_sem 325 "avisando o autor do hierárquico" "AIB10g" prova325
provar_sem 326 "avisando coordenador de outro lote no hierárquico" "AIB10h" prova326
provar_sem 327 "avisando pessoas de outro lote no grave" "AIB15c" prova327
provar_sem 332 "com a justificativa gravável pela sessão" "AIB16c" prova332
provar_sem 333 "retirando o grave de P1" "AIB14d" prova333
provar_sem 334 "sem o estado aberto nas funções de ação" "AIB07d AIB07e AIB09e AIB10i AIB14e AIB16f" prova334
provar_sem 335 "com destino que não atende incidente" "AIB10e" prova335
provar_sem 336 "com destino de outra finalidade" "AIB10d" prova336
provar_sem 337 "com destino de outro lote" "AIB10c" prova337
# PEND-556: cancelar e concluir o RITM pelo console travam o pedido antes do item (20270114100500).
TRAVA_DO_PEDIDO="20270114100500_travar_pedido_antes_do_item.sql"
prova495() { sem_linha "$1/$TRAVA_DO_PEDIDO" '  perform privado.travar_pedido_do_item(p_tarefa_id); -- pedido antes do item'; }
provar_sem 495 "travando o item antes do pedido no console" "ARA23a ARA23b" prova495
# PEND-513: as notas da aprovação com o formato (20270114100600).
NOTAS_DA_APROVACAO="20270114100600_ler_notas_da_aprovacao.sql"
prova496() { sem_linha "$1/$NOTAS_DA_APROVACAO" '  if not found or privado.papel_na_aprovacao(a.id, v_uid) is null then -- notas: quem le a aprovacao' '  if not found then'; }
prova497() { sem_linha "$1/$NOTAS_DA_APROVACAO" '       and n.oculta_em is null and n.excluida_em is null), '"'"'[]'"'"'::jsonb); -- notas: sem ocultas' "       and true), '[]'::jsonb);"; }
provar_sem 496 "com as notas da aprovação para quem não a lê" "ARA24b" prova496
provar_sem 497 "com as notas ocultas na central" "ARA24a" prova497
prova498() { sem_linha "$1/$NOTAS_DA_APROVACAO" '  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- notas da aprovacao' '  if v_uid is null or not privado.usuario_ativo() then'; }
provar_sem 498 "com as notas da aprovação sem o segundo fator" "ARA24c" prova498
# PEND-529: a anonimização limpa os textos novos do problema e da mudança e o autor do escalonamento (20270114100700).
ANON_TEXTOS="20270114100700_anonimiza_textos_de_problema_e_mudanca.sql"
prova499() { sem_linha "$1/$ANON_TEXTOS" '         solucao_definitiva = null, justificativa_sem_mudanca = null, justificativa_fechamento = null -- textos novos do problema' '         justificativa_fechamento = justificativa_fechamento'; }
prova463() { sem_linha "$1/$ANON_TEXTOS" '         revisao_pos_implementacao = null, revisado_por_id = null, excecao_congelamento_por_id = null -- textos novos da mudanca' '         revisado_por_id = revisado_por_id'; }
prova464() { sem_linha "$1/$ANON_TEXTOS" '  update public.escalonamentos set autor_id = null where tarefa_id = p_tarefa and autor_id is not null; -- autor do escalonamento'; }
provar_sem 499 "sem limpar os textos novos do problema" "AIB21a" prova499
provar_sem 463 "sem limpar a revisão e quem revisou a mudança" "AIB21b" prova463
provar_sem 464 "sem tirar o autor do escalonamento" "AIB21c" prova464
# PEND-597 (RN-454): confirmação de criação ao solicitante que abriu pelo portal ou e-mail (20270114100800).
CONFIRMA_CRIACAO="20270114100800_confirma_criacao_ao_solicitante.sql"
prova465() { sem_linha "$1/$CONFIRMA_CRIACAO" "              or (e.tipo_evento = 'criado' and a.uid is not distinct from t.solicitante_id and t.canal_abertura in ('portal', 'email'))) -- RN-454: confirmacao de criacao" '              or false)'; }
prova466() { sem_linha "$1/$CONFIRMA_CRIACAO" "              or (e.tipo_evento = 'criado' and a.uid is not distinct from t.solicitante_id and t.canal_abertura in ('portal', 'email'))) -- RN-454: confirmacao de criacao" "              or e.tipo_evento = 'criado')"; }
provar_sem 465 "sem a confirmação de criação ao solicitante" "CDP12a" prova465
provar_sem 466 "com a confirmação de criação para qualquer canal" "CDP12b LIM07c" prova466
# PEND-553: existência de aprovações para o cabeçalho do portal (20270114100900).
EXISTENCIA_APR="20270114100900_cria_existencia_de_aprovacoes.sql"
prova467() { sem_linha "$1/$EXISTENCIA_APR" '  if v_uid is null or not privado.usuario_ativo() or not privado.mfa_satisfeito() then -- tenho aprovacoes' '  if false then'; }
prova468() { sem_linha "$1/$EXISTENCIA_APR" '              and privado.papel_na_aprovacao(a.id, v_uid) is not null); -- decidida: papel' '              and false);'; }
provar_sem 467 "sem a guarda da existência de aprovações" "ARA25b" prova467
provar_sem 468 "sem as decididas na existência de aprovações" "ARA25a" prova468
# Spec 0034, entrega B: leitura da trilha de auditoria (ADB). A lista tem duas
# cópias (20270114101000 e a vigente 20270114101100, cujo auxiliar
# privado.eventos_da_trilha tem o predicado); toda sabotagem vale nas duas.
trilha_marca() {
  local pasta="$1" marca="$2" nova="$3"
  sino_marca "$pasta/20270114101000_cria_leitura_da_trilha.sql" "$marca" "$nova" \
    && sino_marca "$pasta/20270114101100_corrige_paginas_da_trilha.sql" "$marca" "$nova"
}
evento_marca() { sino_marca "$1/20270114101000_cria_leitura_da_trilha.sql" "$2" "$3"; }
prova469() { trilha_marca "$1" 'trilha: guarda' '  if false then' && evento_marca "$1" 'evento: guarda' '  if false then'; }
prova470() { trilha_marca "$1" 'trilha: papel' '  if false then' && evento_marca "$1" 'evento: papel' '  if false then'; }
prova471() { trilha_marca "$1" 'trilha: predicado' '     and true' && evento_marca "$1" 'evento: predicado' '     and true'; }
prova472() { trilha_marca "$1" 'trilha: vinculo sensivel' '          or true)' && evento_marca "$1" 'evento: vinculo sensivel' '          or true);'; }
prova473() { trilha_marca "$1" 'trilha: acesso por pessoa' '  if false then'; }
prova474() { trilha_marca "$1" 'trilha: acesso ao sensivel' '  if false then' && evento_marca "$1" 'evento: acesso ao sensivel' '  if false then'; }
prova475() { evento_marca "$1" 'trilha: mascara do convite' '  if false'; }
prova476() { trilha_marca "$1" 'trilha: demonstracao' '     and true'; }
provar_sem 469 "sem a guarda da sessão na trilha" "ADB01a ADB01b" prova469
provar_sem 470 "sem a guarda do papel na trilha" "ADB02a ADB02b" prova470
provar_sem 471 "sem o predicado do sensível na trilha" "ADB03a ADB03b ADB09c" prova471
provar_sem 472 "com o vínculo de destino sensível na trilha" "ADB04a" prova472
provar_sem 473 "sem o acesso por pessoa na trilha" "ADB05a" prova473
provar_sem 474 "sem o acesso ao registro sensível na trilha" "ADB06a ADB06b" prova474
provar_sem 475 "sem a máscara do convite na trilha" "ADB07a" prova475
provar_sem 476 "com a demonstração sem o filtro na trilha" "ADB08a" prova476

# Spec 0024, leva C1 (seção 18.4): as leituras do incidente (AIC). As linhas
# marcadas por comentário no fim, em 20270114101200, trocadas pela sino_marca.
# A linha `-- leva c: interno da base` não tem prova: para quem atende, todo
# artigo publicado passa em privado.pode_ler_artigo_interno.
LEVA_C="20270114101200_cria_leituras_da_leva_c.sql"
prova500() { sino_marca "$1/$LEVA_C" 'leva c: guarda' '  if false then -- leva c: guarda'; }
prova501() { sino_marca "$1/$LEVA_C" 'leva c: ve' '  if false -- leva c: ve'; }
prova502() { sino_marca "$1/$LEVA_C" 'leva c: lote' '     or false then -- leva c: lote'; }
prova503() { sino_marca "$1/$LEVA_C" 'leva c: sensivel' '  if v_servico is null then -- leva c: sensivel'; }
prova504() { sino_marca "$1/$LEVA_C" 'leva c: solicitante le' '               true as legivel -- leva c: solicitante le'; }
prova505() { sino_marca "$1/$LEVA_C" 'leva c: lote da base' '           and true -- leva c: lote da base'; }
provar_sem 500 "sem a guarda nas leituras da leva C" "AIC02a" prova500
provar_sem 501 "sem a conferência de quem vê nas leituras da leva C" "AIC01b AIC05b" prova501
provar_sem 502 "sem o lote do perfil isolado nas leituras da leva C" "AIC01c AIC03c" prova502
provar_sem 503 "com erro conhecido no registro sensível" "AIC05a" prova503
provar_sem 504 "sem a legibilidade do artigo pelo solicitante" "AIC04a" prova504
provar_sem 505 "sem o lote da base no erro conhecido" "AIC03b" prova505

# Spec 0024, leva C2 (seção 18.3): pessoas em cópia (AIC07 a AIC12), em
# 20270114101300. A trilha não tem prova de linha (o insert ocupa várias).
COPIA="20270114101300_cria_copia_do_incidente.sql"
prova506() { sino_marca "$1/$COPIA" 'copia: guarda' '  if false then -- copia: guarda'; }
prova507() { sino_marca "$1/$COPIA" 'copia: atende' '  if false then -- copia: atende'; }
prova508() { sino_marca "$1/$COPIA" 'copia: sensivel' '  if false then -- copia: sensivel'; }
prova509() { sino_marca "$1/$COPIA" 'copia: lote' '  if false then -- copia: lote'; }
prova510() { sino_marca "$1/$COPIA" 'copia: teto' '  if false then -- copia: teto'; }
prova511() { sino_marca "$1/$COPIA" 'copia: so observador' '   where pt.tarefa_id = v.id and pt.usuario_id = p_usuario_id; -- copia: so observador'; }
provar_sem 506 "sem a guarda da cópia" "AIC08c" prova506
provar_sem 507 "sem a conferência de quem atende na cópia" "AIC08a AIC12c" prova507
provar_sem 508 "com cópia no registro sensível" "AIC09a" prova508
provar_sem 509 "sem o lote da pessoa em cópia" "AIC10a" prova509
provar_sem 510 "sem o teto da cópia" "AIC11a" prova510
provar_sem 511 "com a retirada de qualquer papel pela cópia" "AIC12b" prova511

# Spec 0024, leva C2b (seção 18.3): resposta e resolução aos filhos (AIC13
# a AIC19), em 20270114101400. A linha das tarefas abertas não tem prova
# própria: a AIC17 prova a paridade com a guarda adiada.
FILHOS="20270114101400_cria_resposta_e_resolucao_aos_filhos.sql"
prova512() { sino_marca "$1/$FILHOS" 'filhos: guarda' '  if false then -- filhos: guarda'; }
prova513() { sino_marca "$1/$FILHOS" 'filhos: ve' '     or false then -- filhos: ve'; }
prova514() { sino_marca "$1/$FILHOS" 'filhos: atende' '  if false then -- filhos: atende'; }
prova515() { sino_marca "$1/$FILHOS" 'filhos: teto' '  if false then -- filhos: teto'; }
prova516() { sino_marca "$1/$FILHOS" 'filhos: restrito' "    when false then 'restrito' -- filhos: restrito"; }
prova517() { sino_marca "$1/$FILHOS" 'filhos: categoria' "    when false then 'grupo_ou_categoria' -- filhos: categoria"; }
prova518() { sino_marca "$1/$FILHOS" 'filhos: grave' "            where true) then 'grave_sem_problema' -- filhos: grave"; }
prova519() { sino_marca "$1/$FILHOS" 'filhos: resposta ao restrito' '    if false then -- filhos: resposta ao restrito'; }
prova520() { sino_marca "$1/$FILHOS" 'filhos: pai resolvido' '  if false then -- filhos: pai resolvido'; }
prova521() { sino_marca "$1/$FILHOS" 'filhos: abertos' "     and true; -- filhos: abertos"; }
prova522() { sino_marca "$1/$FILHOS" 'filhos: contagem' '  if false then -- filhos: contagem'; }
prova523() { sino_marca "$1/$FILHOS" 'filhos: limite' '  v_cabe := true; -- filhos: limite'; }
prova524() { sino_marca "$1/$FILHOS" 'filhos: recusa' '    v_motivo := null; -- filhos: recusa'; }
provar_sem 512 "sem a guarda da ação nos filhos" "AIC18a" prova512
provar_sem 513 "sem o vê do pai" "AIC18b" prova513
provar_sem 514 "sem o atende do pai" "AIC14b" prova514
provar_sem 515 "sem o teto de 100 filhos" "AIC16a" prova515
provar_sem 516 "com o filho restrito resolvido" "AIC15c" prova516
provar_sem 517 "sem a categoria na recusa do filho" "AIC15c AIC17a" prova517
provar_sem 518 "sem o grave na recusa do filho" "AIC15c AIC17a" prova518
provar_sem 519 "com a resposta ao filho restrito" "AIC14a" prova519
provar_sem 520 "sem o pai resolvido" "AIC15a" prova520
provar_sem 521 "com o filho resolvido entre os abertos" "AIC13a AIC14a AIC15c" prova521
provar_sem 522 "com a contagem a quem não atende o pai" "AIC13a" prova522
provar_sem 523 "sem o limite por pessoa" "AIC19a" prova523
provar_sem 524 "sem a recusa do filho" "AIC15c" prova524

# Spec 0034, seção 19 (PEND-146): sem o grant do nome da empresa, a política
# de privacidade sem sessão não lê quem trata os dados.
prova525() { rm -f "$1/20270114101500_publica_nome_da_empresa.sql"; }
provar_sem 525 "sem o grant do nome da empresa a anon" "ADG06a" prova525

# PEND-603: sem a restritiva no destinatário, o despacho avisa o perfil
# isolado de registro do lote com pessoa ou grupo de fora.
prova526() { sino_marca "$1/20270114101600_aplica_lote_no_destinatario.sql" 'despacho: lote' '  v_pode := v_pode; -- despacho: lote'; }
provar_sem 526 "sem a restritiva do lote no destinatário do despacho" "CSN28a" prova526

# Spec 0032, seção 17 (entrega B): a regra de contraste no banco e a guarda
# das quatro RPCs da identidade e da marca.
MARCA="20270114101700_cria_identidade_e_marca.sql"
prova438() { sino_marca "$1/$MARCA" 'regra de contraste' '  if false then -- regra de contraste'; }
provar_sem 438 "sem a regra de contraste no banco" "ADC14b ADC14e" prova438
prova439() {
  local n
  for n in ler_identidade_do_portal salvar_identidade_do_portal ler_marca_da_instalacao salvar_marca_da_instalacao; do
    sino_marca "$1/$MARCA" "$n" || return 1
  done
}
provar_sem 439 "sem a guarda da identidade e da marca" "ADC02r ADC02s ADC02t ADC02u" prova439


# ---------------------------------------------------------------------
# Spec 0035: revisões, citações e imagens do artigo (BCN). Cada prova troca
# uma linha marcada por comentário (`sino_marca`).
REVISOES_0035="20270115100000_cria_revisoes_do_artigo.sql"
CITACOES_0035="20270115100100_cria_referencias_do_artigo.sql"
IMAGENS_0035="20270115100200_cria_imagens_do_artigo.sql"
prova530() { sino_marca "$1/$REVISOES_0035" 'revisao imutavel' '  for each row when (false) execute function privado.recusar_mudanca_de_revisao(); -- revisao imutavel'; }
provar_sem 530 "sem a revisão imutável" "BCN05a BCN05b" prova530
prova531() { sino_marca "$1/$REVISOES_0035" 'historico: bastidores' '  if false then -- historico: bastidores'; }
provar_sem 531 "sem a guarda dos bastidores no histórico" "BCN08a" prova531
prova532() { sino_marca "$1/$REVISOES_0035" 'selos: guarda' '     or false then -- selos: guarda'; }
provar_sem 532 "sem o administrador em aal2 na conferência dos selos" "BCN04b BCN04c" prova532
prova533() { sino_marca "$1/$REVISOES_0035" 'rever: edita' '  if false then -- rever: edita'; }
provar_sem 533 "sem quem edita no rever até" "BCN06c" prova533
prova534() { sino_marca "$1/$REVISOES_0035" 'extras: le' '  if false then -- extras: le'; }
provar_sem 534 "sem quem lê nos extras" "BCN08a" prova534
prova535() { sino_marca "$1/$CITACOES_0035" 'citado: le' '  if false then -- citado: le'; }
provar_sem 535 "sem quem lê no citado por" "BCN12b" prova535
prova536() { sino_marca "$1/$CITACOES_0035" 'citados: le' '       and true -- citados: le'; }
provar_sem 536 "sem quem lê o destino citado" "BCN12b" prova536
prova537() { sino_marca "$1/$IMAGENS_0035" 'imagem: edita' '  if false then -- imagem: edita'; }
provar_sem 537 "sem quem edita no envio da imagem" "BCN14e" prova537
# A linha `-- imagem: tamanho` não tem prova: o teto do base64 (4.194.304
# caracteres, 3 MB decodificados) e o check da tabela já recusam o mesmo.
prova539() { sino_marca "$1/$IMAGENS_0035" 'imagem: tipo' '  if false then -- imagem: tipo'; }
provar_sem 539 "sem o tipo pelos bytes" "BCN14c" prova539
prova540() { sino_marca "$1/$IMAGENS_0035" 'imagem lida: le' '  if not found then -- imagem lida: le'; }
provar_sem 540 "sem quem lê na leitura da imagem" "BCN14f" prova540
