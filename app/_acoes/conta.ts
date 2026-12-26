'use server';
/**
 * Server Actions da conta (spec 0030, RF-CP05 a RF-CP15): perfil e
 * preferências. Adaptador fino (ADR 0025): `exigirSessao`, Zod, caso de uso.
 * O titular é o da sessão; o log nunca leva nome, telefone nem e-mail.
 */
import { revalidatePath } from 'next/cache';
import { gravarAparencia } from '@/app/_aparencia';
import { MENSAGENS_DA_CONTA, salvarPerfil as casoPerfil, salvarPreferencias as casoPreferencias, type Salvamento } from '@/lib/casos-de-uso/conta/conta';
import { temPapelDeAtendimento } from '@/lib/dominio/atendimento/papeis';
import { EsquemaPerfil, EsquemaPreferencias } from '@/lib/dominio/conta/entradas';
import { FalhaDeDependencia } from '@/lib/dominio/erros';
import { log, pilhaSemMensagem } from '@/lib/observabilidade';
import { rota } from '@/lib/rotas';
import { exigirSessao } from '@/lib/sessao';

const texto = (f: FormData, nome: string) => {
  const v = f.get(nome);
  return typeof v === 'string' ? v : '';
};

function falha(evento: string, idCorrelacao: string, erro: unknown): Salvamento {
  if (!(erro instanceof FalhaDeDependencia)) throw erro;
  log.erro(evento, { id_correlacao: idCorrelacao, codigo_erro: 'falha_de_dependencia', pilha: pilhaSemMensagem(erro) });
  return { ok: false, mensagem: MENSAGENS_DA_CONTA.falha };
}

export async function salvarPerfil(_anterior: Salvamento | null, formulario: FormData): Promise<Salvamento> {
  const sessao = await exigirSessao();
  const r = EsquemaPerfil.safeParse({ nome_exibicao: texto(formulario, 'nome_exibicao'), telefone: texto(formulario, 'telefone') });
  if (!r.success) return { ok: false, mensagem: MENSAGENS_DA_CONTA.invalido };
  try {
    const salvo = await casoPerfil({ dados: sessao.dados }, r.data);
    // Os valores carregados passam a ser os salvos ("Descartar" volta a eles).
    if (salvo.ok) revalidatePath(rota('perfil'));
    return salvo;
  } catch (erro) {
    return falha('conta.salvar_perfil_falhou', sessao.idCorrelacao, erro);
  }
}

export async function salvarPreferencias(_anterior: Salvamento | null, formulario: FormData): Promise<Salvamento> {
  const sessao = await exigirSessao();
  const r = EsquemaPreferencias.safeParse({
    pagina: texto(formulario, 'pagina'), portal: texto(formulario, 'portal'), tema: texto(formulario, 'tema'),
    densidade: texto(formulario, 'densidade'), fuso: texto(formulario, 'fuso'),
    email: formulario.getAll('email').filter((v): v is string => typeof v === 'string'),
  });
  if (!r.success) return { ok: false, mensagem: MENSAGENS_DA_CONTA.invalido };
  try {
    const salvo = await casoPreferencias({ dados: sessao.dados }, r.data, temPapelDeAtendimento(sessao.autorizacao.papeis));
    // O layout relê o cookie: tema e densidade valem na hora (RF-CP10).
    if (salvo.ok) await gravarAparencia(r.data);
    return salvo;
  } catch (erro) {
    return falha('conta.salvar_preferencias_falhou', sessao.idCorrelacao, erro);
  }
}
