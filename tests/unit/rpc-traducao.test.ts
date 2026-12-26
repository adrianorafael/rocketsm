/**
 * `chamarRpc` (lib/dados/rpc.ts): a chave `<sqlstate>:<detail>` vence a do
 * SQLSTATE sozinho (spec 0031, C3: `22023:lote`).
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
import { chamarRpc, type Traducoes } from '@/lib/dados/rpc';
import { ErroDeDominio, FalhaDeDependencia } from '@/lib/dominio/erros';

const cliente = (error: unknown) => ({ rpc: async () => ({ data: null, error }) });
const PADRAO: Traducoes = { '22023': { codigo: 'entrada_invalida', mensagem: 'padrão' } };
const COM_DETALHE: Traducoes = { '22023:lote': { codigo: 'entrada_invalida', mensagem: 'lote' } };

async function mensagem(error: unknown, traducoes: Traducoes = COM_DETALHE) {
  const r = await chamarRpc(cliente(error), 'f', {}, PADRAO, traducoes);
  if (r.ok) throw new Error('esperava falha');
  expect(r.erro).toBeInstanceOf(ErroDeDominio);
  return r.erro.message;
}

describe('tradução pelo detail', () => {
  it('usa a chave com o detail quando existe', async () => {
    expect(await mensagem({ code: '22023', details: 'lote' })).toBe('lote');
  });
  it('cai no SQLSTATE quando o detail não tem tradução própria', async () => {
    expect(await mensagem({ code: '22023', details: 'outro' })).toBe('padrão');
    expect(await mensagem({ code: '22023', details: '' })).toBe('padrão');
    expect(await mensagem({ code: '22023' })).toBe('padrão');
  });
  it('a chave com detail também vale no padrão', async () => {
    const r = await chamarRpc(cliente({ code: '22023', details: 'lote' }), 'f', {}, { ...PADRAO, ...COM_DETALHE });
    expect(r.ok ? null : r.erro.message).toBe('lote');
  });
  it('SQLSTATE sem tradução continua falha de dependência', async () => {
    await expect(chamarRpc(cliente({ code: 'XX000', details: 'lote' }), 'f', {}, PADRAO, COM_DETALHE)).rejects.toBeInstanceOf(FalhaDeDependencia);
  });
});
