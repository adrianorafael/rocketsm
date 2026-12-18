# 0046. O proxy lê papel só para o 404 da administração

| | |
| --- | --- |
| **Status** | Proposta |
| **Data** | 2026-12-18 |
| **Quem decidiu** | Desenvolvedor, com o parecer do Arquiteto e do Security Champion na reconferência da 0.20.1 (aceito com condições); aprovação pendente do revisor humano (R-004) |
| **Relacionada a** | `specs/0003-autenticacao-e-autorizacao.md` (RF-A01 e seção 6), `specs/0021-telas-de-pessoas-da-administracao.md` (RF-D02, RN-532, desvio 23), `docs/09-seguranca/reconferencia-0.20.1.md` (seções 3.5 e 3.6, R0201-01, R0201-03 a R0201-05), ADR 0025, ADR 0032, ADR 0040 |

## Contexto

A spec 0003 (RF-A01 e seção 6) diz que o `proxy.ts` só renova a sessão: não redireciona e não lê papel; quem barra é `lib/sessao.ts` em cada página e Server Action, e o banco, pela RLS.

A spec 0021 pede que quem não administra receba em `/administracao` o mesmo 404 da rota inexistente (RF-D02, RN-532). No Next 16.5 instalado, todo `notFound()` lançado por uma página ou um layout sai na casca `<html id="__next_error__">`, com o payload do RSC da rota pedida; só a rota que não casa com nenhuma pasta recebe o not-found desenhado no servidor. Nenhuma correção dentro da árvore de `app/` iguala o corpo (medido no desvio 23 e confirmado na reconferência da 0.20.1, seção 3.1).

A correção da 0.20.1 passou a ler o papel no proxy e mudou a convenção num desvio da spec 0021. A reconferência pediu que a regra nova tivesse lugar próprio (R0201-05).

## Decisão

1. **Só um prefixo.** O proxy lê papel apenas nas requisições de `/administracao` (`ehCaminhoDaAdministracao`, por `rota()`), com sessão e fora da manutenção. Em nenhum outro caminho ele lê papel.
2. **Só escolhe a página do 404.** Quando a conta ativa não tem um dos papéis da área (`PAPEIS_DA_ADMINISTRACAO`, em `lib/seguranca/administracao.ts`), o proxy grava a trilha `acesso_negado_administracao` e reescreve para `/_nao-encontrado`, pasta privada que nunca casa. Ele nunca redireciona, nunca responde 403 e nunca serve conteúdo.
3. **O papel decide antes do segundo fator e da senha pendente.** Os papéis vêm de `public.minha_autorizacao()`, que não depende do `aal`. Quem não administra recebe o 404 também em aal1 com MFA exigido e com a senha pendente (R0201-03). Quem administra segue para a página, que o redireciona ao segundo fator ou ao aceite como antes.
4. **Não é barreira.** A guarda da página (`exigirAdministracao` em `app/administracao/_sessao.ts`), a das Server Actions (`entrar()` em `app/_acoes/administracao.ts`) e a do banco (RPCs e RLS) continuam valendo e conferem o papel de novo. Sem sessão, com a conta inativa ou com a leitura falhando, o proxy devolve o controle à página.
5. **O `matcher` cobre a área inteira.** O `proxy.ts` tem uma entrada própria, `/administracao/:path*`, sem exceção por extensão (R0201-01). A entrada geral nunca exclui por prefixo de pasta nem por extensão: exclui os arquivos de `_next/static/` pela forma do nome (os caracteres que o build gera; um nome inexistente ali recebe do Next um 404 de texto puro, sem HTML), `_next/image` exato e, pelo nome exato, cada arquivo que existe nas pastas de `public/` e cada ícone de `app/` (desde a 0.20.3, PEND-327; antes, a forma do nome deixava um nome inexistente, como `/fontes/nao-existe.woff2`, sair com o 404 HTML sem a CSP com nonce, R0202-01). Assim, toda página dinâmica e todo 404 HTML saem com a CSP com nonce e a correlação (R0201-04; ADR 0040). Arquivo novo, renomeado ou removido em `public/` ou ícone em `app/` muda a lista no mesmo commit: `tests/unit/proxy-matcher.test.ts` remonta a entrada a partir das pastas e exige que seja igual.
6. **Área nova que queira o mesmo entra no mesmo módulo.** Uma área com outros papéis (auditoria, privacidade) precisa de regra por caminho em `lib/seguranca/administracao.ts` antes de existir, senão o proxy a esconde de quem pode vê-la. Nenhum outro módulo do proxy lê papel.

## Alternativas consideradas

| Alternativa | Por que não |
| --- | --- |
| Manter o `notFound()` da página | A casca de erro e o payload do RSC revelam que a rota existe (R020B-01) |
| Título neutro, `not-found.tsx` do segmento ou rota de captura | Medido na 0.20.1: nenhum iguala o corpo |
| O proxy redirecionar ou responder 403 | Viraria barreira no proxy e mudaria a mensagem da área (RN-532) |
| Tirar o filtro de extensão do `matcher` e decidir no próprio proxy | O `matcher` é estático e mais barato; a decisão por extensão no código repetiria a lista de arquivos e rodaria o proxy em todo arquivo de `public/` |
| CSP de reserva no `next.config.ts` para o que o proxy não toca | Duas CSPs para manter; o `matcher` estreito resolve na origem |

## Consequências

- **Melhora:** o 404 de quem não administra é igual ao da rota inexistente em toda forma de caminho que casa com uma página da área, também com extensão de imagem; nenhuma página dinâmica nem 404 HTML sai sem a CSP com nonce (o que sai sem o proxy são os arquivos estáticos que existem e o 404 de texto puro de `_next/static/`).
- **Custa:** uma leitura de `minha_autorizacao()` a mais por requisição de `/administracao` com sessão, prefetch e RSC incluídos (o administrador paga duas por requisição: proxy e página). O proxy passa a rodar também em caminhos com extensão fora das pastas estáticas (por exemplo, um `/favicon.ico` inexistente), com a renovação da sessão.
- **Trade-off aceito:** o proxy deixa de ser só renovação. A regra fica estreita (um prefixo, uma lista, uma decisão) e não substitui nenhuma guarda; se a leitura falha, a página decide, e a falha fecha para o conteúdo, não para o oráculo da rota (resíduo registrado no desvio 23).
- **Resíduos registrados no desvio 23 da spec 0021:** os cabeçalhos de reescrita (`x-middleware-rewrite`, `x-nextjs-rewritten-path`) dizem que a área existe; sem sessão ou com a conta inativa, a rota que existe redireciona para `/entrar`; com a leitura do proxy falhando, a rota que existe sai na casca de erro ou com 500.
- **A verificar num projeto (CT-D13):** a reescrita relativa e o repasse dos cabeçalhos de reescrita na Vercel, e a normalização de caixa e de codificação por cento na borda.
