/**
 * scripts/provisionar/conferir-instalacao.ts: `npm run instalacao:conferir`
 * (spec 0020, RF-H09 a RF-H11; PEND-216, PEND-203 e PEND-096; PV-15 mínimo).
 *
 * Confere, SÓ LENDO, os pré-requisitos do provisionamento que o banco
 * mostra, pela mesma `POSTGRES_URL` que o app usa (o papel que precisa dos
 * grants):
 *   - o papel tem USAGE nos schemas `privado` e `public` (sem ele, o
 *     EXECUTE da função não basta: "permission denied for schema"; 0.19.1,
 *     R0020-02), executa toda função de `privado` que a conexão direta chama
 *     (`FUNCOES_DA_CONEXAO_DIRETA`, a lista de lib/dados/{filas,limite,
 *     contas,retencao}.ts, conferida por tests/unit/provisionamento.test.ts)
 *     e lê, grava e apaga `public.eventos_limite` (PEND-216);
 *   - as extensões que as migrações criam (pgcrypto sempre; unaccent e
 *     pg_cron só onde existem, por isso "a verificar" quando faltam);
 *   - o papel `feedsm_integracao` com login e sem BYPASSRLS (PV-16);
 *   - o gancho de token executável por `supabase_auth_admin` (PV-17; se o
 *     gancho está LIGADO no painel não aparece no banco);
 *   - a última migração aplicada igual à última de supabase/migrations;
 *   - `instalacao.permite_demo` igual a FEEDSM_PERMITE_DEMO (PEND-096) e o
 *     primeiro administrador, só quando o papel lê `instalacao`, `perfis` e
 *     `papeis_usuario` sem RLS (dono sem FORCE, BYPASSRLS ou superusuário;
 *     `row_security_active` por OID). Sujeito à RLS, a leitura sairia vazia
 *     e daria "linha ausente" e "ainda não criado" falsos: o item da leitura
 *     reprova com o remédio e os dois itens saem "não conferido" (spec 0020,
 *     seção 17, PEND-262).
 *
 * Tudo numa transação `read only` (o Postgres recusa qualquer escrita
 * dentro dela); nenhuma função do FeedSM é executada, só os catálogos e
 * `has_*_privilege` por OID (sem resolver nome num schema sem USAGE, que
 * pararia a conferência com 42501; 0.19.2, R0020-16). O que o banco não mostra (Site URL, Redirect URLs,
 * modelos de e-mail, SMTP, gancho ligado, cadastro aberto desligado) sai
 * como lista manual, "a verificar no painel" (PEND-238 proposta), com os
 * valores esperados montados a partir de NEXT_PUBLIC_SITE_URL.
 *
 * Antes de conectar (0.19.1, R0020-04): recusa variável exportada no shell
 * com valor diferente do arquivo de `--env-file`, recusa qualquer `PG*` que
 * o postgres.js usaria, do shell ou do arquivo (seção 18, R0204-01), e passa
 * pelo portão do projeto (`--projeto`, e `--postgres` fora das formas do
 * Supabase; R0020-18), com a NEXT_PUBLIC_SUPABASE_URL obrigatória, a URL do
 * Postgres completa e a conexão do postgres.js conferida
 * (`scripts/provisionar/ambiente.ts`). Desde a seção 19 (R0205-01, R0205-02
 * e R0205-04): `sslmode=verify-full` fora do banco local, a CA de
 * `--ca-postgres` lida e conferida antes de conectar, nenhuma variável do
 * Node que muda o TLS, carrega código ou muda a rede, e a conexão aberta só
 * por `abrirConexaoConferida`, a mesma função do portão.
 *
 * `--papel app` e `--papel dono` (seção 18, R0204-04): com o papel do app
 * sujeito à RLS, a rodada `app` julga os grants e deixa as três tabelas "a
 * verificar" para a rodada `dono`, que julga as tabelas e deixa os grants
 * do app "a verificar"; o GL-31 pede as duas com saída 0. Sem `--papel`, uma
 * rodada só julga tudo. Desde a seção 19 (R0205-03), a rodada `app` com o
 * papel sem RLS (a URL parece a do dono) reprova o item da leitura com texto
 * próprio, e `--papel` repetido é recusado.
 *
 * Nunca imprime valor de variável, URL de conexão nem segredo. Sai com 0
 * quando todo item automático passa, 1 quando algum falha.
 *
 * Roda direto no Node (remoção de tipos), como scripts/seed.ts.
 */
import { readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { rota, urlAbsoluta } from '../../lib/rotas.ts';
import {
  abrirConexaoConferida, divergenciasDoAmbiente, execucaoDireta, flagsDoNodeRecusadas, lerCaDoPostgres, lerConfirmacao, linhaDoPostgres, NODE_SEM_SUPORTE,
  portaoDoProjeto, type ProjetoDoPostgres, variaveisDoNodeNoProcesso, variaveisDoPostgresNoProcesso,
} from './ambiente.ts';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Funções de `privado` que o app chama pela `POSTGRES_URL` (lib/dados). */
export const FUNCOES_DA_CONEXAO_DIRETA = [
  // lib/dados/filas.ts
  'avaliar_slas', 'canal_teams_para_envio', 'concluir_entrega_webhook', 'concluir_envio', 'concluir_execucao',
  'dados_a_recifrar', 'destinos_de_canal', 'enfileirar_webhooks', 'fechar_entregas_presas', 'fechar_execucoes_presas',
  'fechar_incidentes_confirmados',
  'gerar_resumos_email', 'gravar_despacho', 'iniciar_execucao', 'marcar_canal_com_problema', 'modelo_de_conta',
  'modelos_ativos', 'regravar_dado_cifrado', 'regravar_segredo', 'reservar_entregas_webhook', 'reservar_envios',
  'reservar_eventos', 'segredos_a_recifrar',
  // lib/dados/limite.ts
  'reservar_tentativa_de_limite',
  // lib/dados/contas.ts
  'avisar_trocas_de_senha', // scan-secrets:allow (nome de função, sem valor)
  'concluir_convite', 'concluir_pendencia_conta', 'conferir_fatores_conhecidos', 'conta_auth_por_email',
  'falhar_convite', 'reservar_convites', 'reservar_pedidos_de_conta',
  // lib/dados/retencao.ts
  'concluir_pendencia_lgpd', 'executar_retencao', 'fuso_da_instalacao', 'limpar_acessos_vencidos', 'reservar_pendencias_lgpd',
  // lib/dados/acessos.ts
  'registrar_acesso',
] as const;

/** Extensão que as migrações criam sem condição. */
export const EXTENSOES_EXIGIDAS = ['pgcrypto'] as const;
/** Criadas só onde existem (busca sem acento, agenda do banco): sem elas, a verificar. */
export const EXTENSOES_DESEJADAS = ['unaccent', 'pg_cron'] as const;

/** O que a leitura do banco devolve. */
export type FatosDoBanco = {
  papel: string;
  /** USAGE do papel nos schemas (R0020-02). */
  schemas: { privado: boolean; public: boolean };
  funcoesSemExecucao: string[];
  eventosLimite: { select: boolean; insert: boolean; delete: boolean };
  extensoes: string[];
  integracao: { existe: boolean; login: boolean; bypassrls: boolean };
  gancho: { existe: boolean; executavelPeloAuth: boolean | null };
  ultimaMigracaoAplicada: string | null;
  instalacao: { permiteDemo: boolean; bootstrapConcluido: boolean; goLiveConcluido: boolean } | null;
  /** O papel lê instalacao, perfis e papeis_usuario (sem isso, o primeiro administrador fica a verificar). */
  leituraDoPerfil: boolean;
  /**
   * A RLS vale para o papel em alguma das três tabelas (PEND-262): a leitura
   * sairia vazia, então elas não são lidas.
   */
  sujeitoARls: boolean;
  administradoresDoSeed: number;
};

/** Executor mínimo do postgres.js (`sql.begin` com opções e o template). */
export type ExecutorSql = {
  begin<T>(opcoes: string, cb: (tx: ConsultaSql) => Promise<T>): Promise<T>;
};
export type ConsultaSql = (partes: TemplateStringsArray, ...valores: unknown[]) => Promise<Record<string, unknown>[]>;

/**
 * Lê os fatos numa transação só de leitura.
 *
 * @param sql - Conexão do postgres.js (ou dublê).
 */
export async function lerFatos(sql: ExecutorSql): Promise<FatosDoBanco> {
  // Sem USAGE num schema, resolver nome nele (to_regclass, has_table_privilege
  // pelo nome) levanta 42501 e aborta a transação inteira (R0020-16): tudo o
  // que pode faltar sai dos catálogos e de has_*_privilege por OID, que não
  // exigem USAGE, e só se lê tabela de um schema com o USAGE dele.
  return sql.begin('read only', async (tx) => {
    const [papel] = await tx`select current_user::text as nome`;
    const [schemas] = await tx`
      select coalesce(bool_or(n.nspname = 'privado' and has_schema_privilege(current_user, n.oid, 'usage')), false) as privado,
             coalesce(bool_or(n.nspname = 'public' and has_schema_privilege(current_user, n.oid, 'usage')), false) as publico,
             coalesce(bool_or(n.nspname = 'supabase_migrations' and has_schema_privilege(current_user, n.oid, 'usage')), false) as migracoes
        from pg_catalog.pg_namespace n
       where n.nspname in ('privado', 'public', 'supabase_migrations')`;
    const publico = Boolean(schemas?.publico);
    const funcoes = await tx`
      select f.nome,
             coalesce((select bool_or(has_function_privilege(current_user, p.oid, 'execute'))
                         from pg_catalog.pg_proc p
                         join pg_catalog.pg_namespace n on n.oid = p.pronamespace
                        where n.nspname = 'privado' and p.proname = f.nome), false) as pode
        from unnest(${[...FUNCOES_DA_CONEXAO_DIRETA]}::text[]) f(nome)`;
    const [limite] = await tx`
      select coalesce(bool_or(has_table_privilege(current_user, c.oid, 'select')), false) as sel,
             coalesce(bool_or(has_table_privilege(current_user, c.oid, 'insert')), false) as ins,
             coalesce(bool_or(has_table_privilege(current_user, c.oid, 'delete')), false) as del
        from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname = 'eventos_limite'`;
    const extensoes = await tx`select extname::text as nome from pg_catalog.pg_extension`;
    const [integracao] = await tx`
      select count(*) > 0 as existe, coalesce(bool_or(rolcanlogin), false) as login, coalesce(bool_or(rolbypassrls), false) as bypass
        from pg_catalog.pg_roles where rolname = 'feedsm_integracao'`;
    const [gancho] = await tx`
      select count(*) > 0 as existe,
             case when count(*) = 0 or not exists (select 1 from pg_catalog.pg_roles where rolname = 'supabase_auth_admin') then null
                  else bool_or(has_function_privilege('supabase_auth_admin', p.oid, 'execute')) end as auth
        from pg_catalog.pg_proc p
        join pg_catalog.pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.proname = 'gancho_token_acesso'
         and p.pronargs = 1 and p.proargtypes[0] = 'pg_catalog.jsonb'::pg_catalog.regtype`;
    // Só lê o que o papel pode ler: sem o grant, o fato fica ausente em vez de derrubar a conferência.
    const [migracoes] = await tx`
      select coalesce(bool_or(has_table_privilege(current_user, c.oid, 'select')), false) as pode
        from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'supabase_migrations' and c.relname = 'schema_migrations'`;
    let ultima: string | null = null;
    if (schemas?.migracoes && migracoes?.pode) {
      const [m] = await tx`select max(version)::text as versao from supabase_migrations.schema_migrations`;
      ultima = (m?.versao as string | null) ?? null;
    }
    // PEND-262: row_security_active pelo OID (sem resolver nome) diz se a RLS
    // vale para o papel; valendo, a leitura sairia vazia e não é feita.
    // PEND-335: o ensaio do banco (qa/banco/rodar.sh) extrai esta consulta
    // da linha `const [leitura] = await tx` (com a crase) até o primeiro
    // fim de linha em crase e ponto e vírgula, e a roda com sete papéis
    // (PRV13 de qa/banco/provisionamento.sql; a Prova 72 troca o bool_or da
    // linha do sujeito). Mantenha a forma e nenhuma interpolação nela.
    const [leitura] = await tx`
      select count(*) = 3 and coalesce(bool_and(has_table_privilege(current_user, c.oid, 'select')), false) as pode,
             coalesce(bool_or(pg_catalog.row_security_active(c.oid)), false) as sujeito
        from pg_catalog.pg_class c
        join pg_catalog.pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relname in ('instalacao', 'perfis', 'papeis_usuario')`;
    const sujeitoARls = Boolean(leitura?.sujeito);
    const podeLer = publico && Boolean(leitura?.pode) && !sujeitoARls;
    const [inst] = podeLer ? await tx`
      select permite_demo, bootstrap_concluido_em is not null as bootstrap, go_live_concluido_em is not null as go_live
        from public.instalacao where id` : [];
    const [seed] = podeLer ? await tx`
      select count(*)::int as total from public.perfis p
        join public.papeis_usuario pu on pu.usuario_id = p.id and pu.papel = 'administrador'
       where p.origem = 'seed' and p.ativo and p.anonimizado_em is null` : [];
    return {
      papel: String(papel?.nome ?? ''),
      schemas: { privado: Boolean(schemas?.privado), public: publico },
      funcoesSemExecucao: funcoes.filter((f) => !f.pode).map((f) => String(f.nome)).sort(),
      eventosLimite: { select: Boolean(limite?.sel), insert: Boolean(limite?.ins), delete: Boolean(limite?.del) },
      extensoes: extensoes.map((x) => String(x.nome)),
      integracao: { existe: Boolean(integracao?.existe), login: Boolean(integracao?.login), bypassrls: Boolean(integracao?.bypass) },
      gancho: { existe: Boolean(gancho?.existe), executavelPeloAuth: gancho?.auth === null || gancho?.auth === undefined ? null : Boolean(gancho.auth) },
      ultimaMigracaoAplicada: ultima,
      instalacao: inst ? { permiteDemo: Boolean(inst.permite_demo), bootstrapConcluido: Boolean(inst.bootstrap), goLiveConcluido: Boolean(inst.go_live) } : null,
      leituraDoPerfil: podeLer,
      sujeitoARls,
      administradoresDoSeed: Number(seed?.total ?? 0),
    };
  });
}

/** Um item da conferência. `ok: null` é "a verificar" (o banco não mostra). */
export type ItemDaConferencia = { item: string; ok: boolean | null; detalhe: string };

/**
 * A rodada da conferência (spec 0020, seção 18, R0204-04): `app` com a
 * `POSTGRES_URL` do app (julga os grants; as tabelas sob RLS ficam para a
 * rodada do dono), `dono` com a URL do dono das tabelas (julga as tabelas;
 * os grants do app ficam para a rodada do app), ou null (sem `--papel`: uma
 * rodada só julga tudo, como na seção 17).
 */
export type ModoDaConferencia = 'app' | 'dono' | null;

/** A linha do terminal com o modo e o papel conectado (o operador confere o papel pelo inventário). */
export function linhaDaRodada(modo: ModoDaConferencia, papel: string): string {
  return modo === null
    ? `Rodada única (sem --papel), papel conectado: ${papel}.`
    : `Rodada --papel ${modo}, papel conectado: ${papel}; confira pelo inventário que é o papel ${modo === 'app' ? 'do app' : 'dono das tabelas'}.`;
}

/**
 * Avalia os fatos contra o esperado. Função pura.
 *
 * @param f - Os fatos lidos.
 * @param esperado - FEEDSM_PERMITE_DEMO e a última migração do repositório.
 * @param modo - A rodada (`--papel`); null julga tudo.
 */
export function avaliar(f: FatosDoBanco, esperado: { permiteDemo: boolean; ultimaMigracao: string | null }, modo: ModoDaConferencia = null): ItemDaConferencia[] {
  const itens: ItemDaConferencia[] = [];
  const faltam = f.funcoesSemExecucao;
  const semUsage = f.schemas.privado ? '' : 'sem USAGE no schema privado (o EXECUTE não basta: permission denied for schema)';
  // R0204-04: na rodada do dono, os grants são os do dono, não os do app.
  const grantsDoDono = 'não julgado na rodada do dono: os grants do app valem pela rodada --papel app';
  const funcoesOk = faltam.length === 0 && f.schemas.privado;
  const funcoesDetalhe = [semUsage, faltam.length === 0 ? `${FUNCOES_DA_CONEXAO_DIRETA.length} de ${FUNCOES_DA_CONEXAO_DIRETA.length} com EXECUTE` : `sem execução ou ausentes: ${faltam.join(', ')}`]
    .filter(Boolean).join('; ');
  itens.push({
    item: `Funções de privado executáveis pelo papel da POSTGRES_URL (${f.papel})`,
    ok: modo === 'dono' ? null : funcoesOk,
    detalhe: modo === 'dono' ? `${grantsDoDono} (${funcoesDetalhe})` : funcoesDetalhe,
  });
  const l = f.eventosLimite;
  const limiteDetalhe = `${f.schemas.public ? '' : 'sem USAGE no schema public; '}select ${l.select}, insert ${l.insert}, delete ${l.delete}`;
  itens.push({
    item: 'public.eventos_limite: select, insert e delete (limite de taxa)',
    ok: modo === 'dono' ? null : l.select && l.insert && l.delete && f.schemas.public,
    detalhe: modo === 'dono' ? `${grantsDoDono} (${limiteDetalhe})` : limiteDetalhe,
  });
  const semExtensao = EXTENSOES_EXIGIDAS.filter((x) => !f.extensoes.includes(x));
  const semDesejada = EXTENSOES_DESEJADAS.filter((x) => !f.extensoes.includes(x));
  itens.push({
    item: 'Extensões das migrações',
    ok: semExtensao.length > 0 ? false : semDesejada.length > 0 ? null : true,
    detalhe: semExtensao.length > 0 ? `faltam: ${semExtensao.join(', ')}`
      : semDesejada.length > 0 ? `sem ${semDesejada.join(', ')}: a verificar (criadas só onde existem)` : [...EXTENSOES_EXIGIDAS, ...EXTENSOES_DESEJADAS].join(', '),
  });
  itens.push({
    item: 'Papel feedsm_integracao com login e sem BYPASSRLS (PV-16)',
    ok: f.integracao.existe && f.integracao.login && !f.integracao.bypassrls,
    detalhe: !f.integracao.existe ? 'papel ausente' : `login ${f.integracao.login}, bypassrls ${f.integracao.bypassrls}`,
  });
  itens.push({
    item: 'Gancho public.gancho_token_acesso executável por supabase_auth_admin (PV-17)',
    ok: !f.gancho.existe ? false : f.gancho.executavelPeloAuth,
    detalhe: !f.gancho.existe ? 'função ausente' : f.gancho.executavelPeloAuth === null ? 'papel supabase_auth_admin ausente: a verificar' : `execução ${f.gancho.executavelPeloAuth}`,
  });
  itens.push({
    item: 'Última migração aplicada igual à do repositório',
    ok: f.ultimaMigracaoAplicada === null || esperado.ultimaMigracao === null ? null : f.ultimaMigracaoAplicada === esperado.ultimaMigracao,
    detalhe: f.ultimaMigracaoAplicada === null ? 'supabase_migrations.schema_migrations ausente: confira com npm run db:status'
      : `aplicada ${f.ultimaMigracaoAplicada}, repositório ${esperado.ultimaMigracao ?? 'desconhecida'}`,
  });
  // PEND-262: sujeito à RLS, a leitura vazia não vira "linha ausente" nem "ainda não criado".
  // R0204-04: na rodada do app, as tabelas sob RLS ficam para a rodada do dono, sem reprovar.
  const paraODono = modo === 'app' && f.sujeitoARls;
  const naRodadaDoDono = 'conferir na rodada do dono (--papel dono)';
  // R0205-03 (seção 19): a rodada do app só existe porque o app está sujeito à
  // RLS; sem RLS, a URL parece a do dono, e a rodada reprova com texto próprio.
  const appSemRls = modo === 'app' && !f.sujeitoARls;
  itens.push({
    item: 'Leitura de instalacao, perfis e papeis_usuario sem RLS (dono das tabelas ou BYPASSRLS)',
    ok: paraODono ? null : appSemRls ? false : !f.sujeitoARls,
    detalhe: paraODono
      ? `o papel ${f.papel} está sujeito à RLS nessas tabelas, como se espera do app: ${naRodadaDoDono}`
      : appSemRls
        ? `rodada --papel app: o papel conectado (${f.papel}) lê as tabelas sem RLS: esta não parece a URL do app (é a do dono?); com a URL do app já dona das tabelas, rode sem --papel (docs/provisionamento.md, passo 7)`
      : f.sujeitoARls
        ? `o papel ${f.papel} está sujeito à RLS nessas tabelas: a leitura sairia vazia, então o espelho e o primeiro administrador não foram conferidos. ` +
          (modo === 'dono'
            ? 'A rodada --papel dono precisa da POSTGRES_URL do papel dono das tabelas (docs/provisionamento.md, passo 7)'
            : 'Rode de novo com a POSTGRES_URL do papel dono das tabelas para estes itens; os grants valem pela rodada com a POSTGRES_URL do app (docs/provisionamento.md, passo 7)')
        : 'sem RLS para o papel',
  });
  const naoConferido = paraODono ? naRodadaDoDono : 'não conferido: o papel está sujeito à RLS (item da leitura sem RLS)';
  itens.push({
    item: 'instalacao.permite_demo igual a FEEDSM_PERMITE_DEMO (PEND-096)',
    ok: paraODono ? null : !f.sujeitoARls && f.instalacao !== null && f.instalacao.permiteDemo === esperado.permiteDemo,
    detalhe: f.sujeitoARls ? naoConferido
      : f.instalacao === null ? 'linha da instalação ausente ou sem leitura pelo papel' : `banco ${f.instalacao.permiteDemo}, ambiente ${esperado.permiteDemo}; o seed grava o espelho`,
  });
  itens.push({
    item: 'Primeiro administrador do seed',
    ok: paraODono ? null : f.sujeitoARls ? false : !f.leituraDoPerfil ? null : f.administradoresDoSeed > 0 || (f.instalacao?.bootstrapConcluido ?? false) ? true : null,
    detalhe: f.sujeitoARls ? naoConferido
      : !f.leituraDoPerfil ? 'sem leitura de instalacao, perfis ou papeis_usuario pelo papel: a verificar'
      : f.instalacao?.bootstrapConcluido ? 'primeiro acesso concluído'
        : f.administradoresDoSeed > 0 ? 'criado, primeiro acesso pendente' : 'ainda não criado: rode o seed (docs/provisionamento.md, passo 8)',
  });
  return itens;
}

/**
 * O que o banco não mostra, com os valores esperados (Auth do projeto).
 * Modelo com `{{ .TokenHash }}` conferido em
 * https://supabase.com/docs/guides/auth/auth-email-templates (2026-12-12).
 *
 * @param site - NEXT_PUBLIC_SITE_URL.
 */
export function itensManuais(site: string): string[] {
  const destino = urlAbsoluta(site, rota('confirmar-acesso'));
  return [
    `Authentication, URL Configuration: Site URL = ${new URL(site).origin}`,
    `Authentication, URL Configuration: Redirect URLs inclui ${destino}`,
    `Modelo "Invite user": link {{ .SiteURL }}${rota('confirmar-acesso')}?token_hash={{ .TokenHash }}&type=invite (nunca {{ .ConfirmationURL }}; PEND-203)`,
    `Modelo "Reset password": link {{ .SiteURL }}${rota('confirmar-acesso')}?token_hash={{ .TokenHash }}&type=recovery (PEND-203)`,
    'Authentication, Hooks: Custom Access Token Hook ligado em public.gancho_token_acesso (PV-17)',
    'Authentication, SMTP próprio configurado e testado (PV-10)',
    'Authentication: cadastro aberto (signups) desligado (RN-514)',
  ];
}

/** A última migração do repositório (o prefixo de 14 dígitos). */
export function ultimaMigracaoDoRepositorio(pasta: string = resolve(RAIZ, 'supabase', 'migrations')): string | null {
  const versoes = readdirSync(pasta).map((n) => /^(\d{14})_.+\.sql$/.exec(n)?.[1]).filter((v): v is string => Boolean(v)).sort();
  return versoes.at(-1) ?? null;
}

const EsquemaDaConferencia = z.object({
  POSTGRES_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'precisa ser uma URL postgres:// ou postgresql://' }),
  // Obrigatória desde a seção 17 (R0020-18): o --projeto é conferido contra ela.
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/, error: 'precisa ser uma URL http(s)' }),
  NEXT_PUBLIC_SITE_URL: z.url({ protocol: /^https?$/, error: 'precisa ser uma URL http(s)' }),
  FEEDSM_PERMITE_DEMO: z.enum(['true', 'false'], { error: 'precisa ser true ou false' }),
});

/**
 * Confere os argumentos e o ambiente da conferência.
 *
 * @param argumentos - process.argv sem os dois primeiros (`--projeto`, `--postgres`, `--papel`).
 * @param fonte - process.env.
 * @param execArgv - process.execArgv (os arquivos de --env-file; flag do Node
 *   fora de --env-file e --env-file-if-exists é recusada, seção 20).
 * @param lerArquivo - Leitura do arquivo de ambiente (dublê nos testes).
 * @param lerCa - Leitura do arquivo de `--ca-postgres` (dublê nos testes).
 * @returns As variáveis, ou os problemas (sem valores).
 */
export function conferirAmbiente(
  argumentos: readonly string[], fonte: Record<string, string | undefined>, execArgv: readonly string[] = [],
  lerArquivo?: (caminho: string) => string | null, lerCa?: (caminho: string) => string | null,
): { ok: true; postgresUrl: string; ca: string[] | null; site: string; permiteDemo: boolean; projeto: ProjetoDoPostgres; papel: ModoDaConferencia } | { ok: false; problemas: string[] } {
  // R0204-01 (seção 18): nenhuma PG* do postgres.js, venha do shell ou do arquivo.
  // R0205-02 (seção 19): nem as variáveis do Node que mudam o TLS, carregam código ou mudam a rede.
  const divergentes = [
    ...divergenciasDoAmbiente(Object.keys(EsquemaDaConferencia.shape), execArgv, fonte, lerArquivo),
    ...variaveisDoPostgresNoProcesso(execArgv, fonte, lerArquivo),
    ...variaveisDoNodeNoProcesso(execArgv, fonte, lerArquivo),
    // R0207-03 (seção 20): só --env-file e --env-file-if-exists na linha de comando do node.
    ...flagsDoNodeRecusadas(execArgv),
  ];
  const lidos = lerConfirmacao(argumentos);
  const argumentosRuins = [...lidos.problemas];
  // R0205-01: a CA de --ca-postgres é lida e conferida antes de qualquer conexão.
  let ca: string[] | null = null;
  if (lidos.confirmacao.ca) {
    const lida = lerCaDoPostgres(lidos.confirmacao.ca, lerCa);
    if (lida.ok) ca = lida.certificados;
    else argumentosRuins.push(lida.problema);
  }
  // R0204-04: --papel app ou --papel dono; sem ele, a rodada única.
  // R0205-03 (seção 19): repetido é recusado, mesmo com o mesmo valor.
  let papel: ModoDaConferencia = null;
  let papeis = 0;
  for (let i = 0; i < lidos.outros.length; i++) {
    const a = lidos.outros[i]!;
    if (a === '--papel') {
      if (++papeis === 2) argumentosRuins.push('--papel repetido: passe uma vez só (docs/provisionamento.md, passo 7)');
      const valor = lidos.outros[i + 1];
      if (valor === 'app' || valor === 'dono') {
        papel = valor;
        i++;
      } else {
        argumentosRuins.push('--papel precisa de app ou dono (docs/provisionamento.md, passo 7)');
        if (valor !== undefined && !valor.startsWith('--')) i++;
      }
    } else {
      argumentosRuins.push(`argumento desconhecido: ${a}`);
    }
  }
  const limpa = Object.fromEntries(Object.entries(fonte).filter(([, v]) => v !== undefined && v !== ''));
  const r = EsquemaDaConferencia.safeParse(limpa);
  if (!r.success) {
    return { ok: false, problemas: [...divergentes, ...argumentosRuins, ...new Set(r.error.issues.map((p) => {
      const nome = String(p.path[0]);
      return limpa[nome] !== undefined ? `${nome}: ${p.message}` : `${nome}: não definida`;
    }))] };
  }
  // R0020-18: o mesmo portão do seed, antes de conectar.
  const portao = portaoDoProjeto(lidos.confirmacao, r.data.NEXT_PUBLIC_SUPABASE_URL, r.data.POSTGRES_URL, 'POSTGRES_URL', 'conferir.env', { ca });
  const problemas = [...divergentes, ...argumentosRuins, ...(portao.ok ? [] : portao.problemas)];
  if (problemas.length > 0 || !portao.ok) return { ok: false, problemas };
  return { ok: true, postgresUrl: r.data.POSTGRES_URL, ca, site: r.data.NEXT_PUBLIC_SITE_URL, permiteDemo: r.data.FEEDSM_PERMITE_DEMO === 'true', projeto: portao.projeto, papel };
}

async function principal(): Promise<number> {
  const amb = conferirAmbiente(process.argv.slice(2), process.env, process.execArgv);
  if (!amb.ok) {
    console.error('Conferência recusada:\n' + amb.problemas.map((p) => `  - ${p}`).join('\n'));
    return 1;
  }
  console.log(linhaDoPostgres(amb.projeto, 'POSTGRES_URL'));
  // Seção 19 (R0205-04): a mesma função do portão monta, confere e abre; o
  // cliente usado é o que foi julgado.
  const conexao = abrirConexaoConferida(amb.postgresUrl, 'POSTGRES_URL', amb.ca, { onnotice: () => undefined, arquivo: 'conferir.env' });
  if (!conexao.ok) {
    console.error('Conferência recusada:\n' + conexao.problemas.map((p) => `  - ${p}`).join('\n'));
    return 1;
  }
  const sql = conexao.sql;
  try {
    const fatos = await lerFatos(sql as unknown as ExecutorSql);
    console.log(linhaDaRodada(amb.papel, fatos.papel));
    const itens = avaliar(fatos, { permiteDemo: amb.permiteDemo, ultimaMigracao: ultimaMigracaoDoRepositorio() }, amb.papel);
    for (const i of itens) console.log(`${i.ok === true ? '[ok]' : i.ok === false ? '[falhou]' : '[a verificar]'} ${i.item}: ${i.detalhe}`);
    console.log('\nA verificar no painel do Supabase (o banco não mostra):');
    for (const m of itensManuais(amb.site)) console.log(`  [ ] ${m}`);
    return itens.some((i) => i.ok === false) ? 1 : 0;
  } catch (erro) {
    const codigo = erro && typeof erro === 'object' && 'code' in erro ? String(erro.code).slice(0, 40) : 'desconhecido';
    console.error(`Conferência falhou (${codigo}). Nada foi alterado.`);
    return 1;
  } finally {
    await sql.end({ timeout: 5 });
  }
}

// Só executa quando chamado como script, não quando importado por um teste.
// `import.meta.main` em vez da comparação com process.argv[1], que falhava
// com espaço, acento ou symlink no caminho e saía com 0 sem conferir nada
// (R0020-03; Node 22.18, experimental no Node 22). Sem ele (Node anterior),
// recusa com 1 (0.19.2, PEND-255).
const execucao = execucaoDireta(import.meta.main);
if (execucao === 'sem_suporte') {
  console.error(NODE_SEM_SUPORTE);
  process.exitCode = 1;
} else if (execucao === 'sim') {
  process.exitCode = await principal();
}
