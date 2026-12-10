/**
 * "Por que esta pessoa vê este registro?" (spec 0011, RF-U18; RF-329): os
 * motivos que `public.explicar_acesso` devolve viram frases em pt-BR. O
 * cálculo é do banco, pelas próprias funções da RLS; aqui só o texto.
 * Domínio puro (SD-005).
 */
import { z } from 'zod';

const Texto = z.string();
const TextoOuNulo = z.string().nullable();

/** Os motivos, como o banco os devolve (migração 20261211100100, `privado.motivos_de_acesso`). */
export const Motivo = z.discriminatedUnion('regra', [
  z.object({ regra: z.literal('papel'), papel: Texto }),
  z.object({ regra: z.literal('solicitante') }),
  z.object({ regra: z.literal('participante'), papel: Texto }),
  z.object({ regra: z.literal('responsavel') }),
  z.object({ regra: z.literal('grupo'), grupo: Texto, nivel: TextoOuNulo }),
  z.object({ regra: z.literal('heranca'), grupo: Texto, pai: Texto }),
  z.object({ regra: z.literal('ler_todos'), grupo: Texto }),
  z.object({ regra: z.literal('gestor_de_mudancas') }),
  z.object({ regra: z.literal('tarefa_filha'), registro: Texto, grupo: TextoOuNulo, tipo_pai: Texto }),
  z.object({ regra: z.literal('item_da_requisicao'), registro: Texto, grupo: TextoOuNulo }),
  z.object({ regra: z.literal('pai'), registro: Texto, grupo: TextoOuNulo }),
  z.object({ regra: z.literal('aprovador') }),
  z.object({ regra: z.literal('trava_sensivel') }),
]);
export type Motivo = z.infer<typeof Motivo>;

const NOMES_DOS_PAPEIS: Record<string, string> = {
  administrador: 'administrador', auditor: 'auditor', observador: 'observador', aprovador: 'aprovador',
  responsavel: 'responsável', solicitante: 'solicitante', beneficiario: 'beneficiário',
};

const NOMES_DOS_NIVEIS: Record<string, string> = {
  nenhum: 'sem acesso ao tipo', ler_atribuidos: 'só leitura', atender_atribuidos: 'atende', ler_todos: 'lê todos do tipo',
};

/** "deste item", "desta requisição": o registro de onde a pergunta parte. */
const ESTE_REGISTRO: Record<string, string> = {
  requisicao: 'desta requisição', item_requisicao: 'deste item', incidente: 'deste incidente',
  problema: 'deste problema', mudanca: 'desta mudança',
};

function doGrupo(grupo: string | null): string {
  return grupo === null ? 'Responsável' : `Membro do grupo ${grupo}`;
}

/** A frase de um motivo. */
export function fraseDoMotivo(m: Motivo): string {
  switch (m.regra) {
    case 'papel':
      return `Tem o papel ${NOMES_DOS_PAPEIS[m.papel] ?? m.papel}, que lê todos os registros`;
    case 'solicitante':
      return 'Abriu o registro';
    case 'participante':
      return `Participa do registro como ${NOMES_DOS_PAPEIS[m.papel] ?? m.papel}`;
    case 'responsavel':
      return 'É responsável pelo registro';
    case 'grupo':
      return `Membro do grupo ${m.grupo}, ao qual o registro está atribuído (${NOMES_DOS_NIVEIS[m.nivel ?? 'atender_atribuidos'] ?? m.nivel})`;
    case 'heranca':
      return `Membro do grupo ${m.pai}, pai do grupo ${m.grupo}, que mostra os registros ao pai`;
    case 'ler_todos':
      return `Membro do grupo ${m.grupo}, que lê todos os registros deste tipo`;
    case 'gestor_de_mudancas':
      return 'Tem o papel gestor de mudanças';
    case 'tarefa_filha':
      return `${doGrupo(m.grupo)}, atribuído à ${m.registro}, filha ${ESTE_REGISTRO[m.tipo_pai] ?? 'deste registro'}`;
    case 'item_da_requisicao':
      return `${doGrupo(m.grupo)}, atribuído ao ${m.registro}, item desta requisição`;
    case 'pai':
      return `${doGrupo(m.grupo)}, atribuído ao ${m.registro}, de que este registro é filho`;
    case 'aprovador':
      return 'Aprova uma APR deste registro';
    case 'trava_sensivel':
      return 'O registro é sensível e a pessoa não está em grupo com acesso sensível ao item';
  }
}

/**
 * O resumo para a tela: as frases dos motivos ou, sem nenhum, a recusa.
 * A trava sensível prevalece: quem não passa por ela não vê, mesmo com outro motivo.
 */
export function explicarAcesso(ve: boolean, motivos: readonly Motivo[]): string[] {
  if (motivos.length === 0) return [ve ? 'Vê por uma regra sem descrição.' : 'Não vê este registro: nenhuma regra dá acesso.'];
  return motivos.map(fraseDoMotivo);
}
