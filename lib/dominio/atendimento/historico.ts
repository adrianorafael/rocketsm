/**
 * Como a aba Histórico escreve cada mudança (spec 0024, RF-IN11). Os nomes de
 * pessoa, grupo, categoria, serviço, motivo e código já vêm do banco; aqui só
 * os rótulos dos campos e dos valores de lista fechada.
 */
import { estadoDe } from '@/lib/dominio/portal/apresentacao';
import { rotuloDoVinculo } from './vinculos';

const CAMPOS: Record<string, string> = {
  estado: 'Estado', motivo_espera: 'Motivo da espera', prioridade: 'Prioridade', impacto: 'Impacto', urgencia: 'Urgência',
  grupo_atribuido_id: 'Grupo', responsavel_id: 'Responsável', categoria_id: 'Categoria', servico_id: 'Serviço',
  titulo: 'Título', descricao: 'Descrição', sistemas_afetados: 'Sistema afetado', solicitante_id: 'Solicitante',
  motivo_cancelamento_id: 'Motivo do cancelamento', incidente_grave: 'Incidente grave', codigo_resolucao: 'Código de resolução',
};

const OBJETOS = { registro: 'Registro', vinculo: 'Vínculo', nota_publica: 'Nota pública', nota_privada: 'Nota privada' } as const;
const OPERACOES = { inclusao: 'criado', alteracao: 'alterado', exclusao: 'excluído' } as const;
const OPERACOES_DA_NOTA = { inclusao: 'escrita', alteracao: 'alterada', exclusao: 'excluída' } as const;

export function tituloDoHistorico(objeto: keyof typeof OBJETOS, operacao: keyof typeof OPERACOES): string {
  const nota = objeto === 'nota_publica' || objeto === 'nota_privada';
  return `${OBJETOS[objeto]} ${nota ? OPERACOES_DA_NOTA[operacao] : OPERACOES[operacao]}`;
}

function valor(campo: string, v: string | null): string {
  if (v === null) return 'vazio';
  if (campo === 'estado') return estadoDe(v).rotulo;
  if (campo === 'incidente_grave') return v === 'true' ? 'Sim' : 'Não';
  if (campo === 'motivo_espera') return v.replaceAll('_', ' ');
  return v;
}

export function fraseDaMudanca(objeto: keyof typeof OBJETOS, m: { campo: string; de: string | null; para: string | null }): string {
  if (objeto === 'vinculo') {
    const entrada = m.campo.endsWith('_entrada');
    const tipo = entrada ? m.campo.slice(0, -'_entrada'.length) : m.campo;
    return `${rotuloDoVinculo(tipo, entrada ? 'entrada' : 'saida')}: ${m.para ?? m.de ?? ''}`;
  }
  return `${CAMPOS[m.campo] ?? m.campo}: de ${valor(m.campo, m.de)} para ${valor(m.campo, m.para)}`;
}
