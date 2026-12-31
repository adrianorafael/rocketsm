/**
 * O envio da imagem pela tela (spec 0035, RF-BC22): confere tamanho e tipo
 * antes (a rota e o banco conferem de novo) e devolve o Markdown pronto.
 */
import { markdownDaImagem, TAMANHO_MAXIMO_DA_IMAGEM, tipoDaImagem } from '@/lib/dominio/conhecimento/imagens';
import { rota } from '@/lib/rotas';

export type ImagemEnviada = { ok: true; id: string; markdown: string } | { ok: false; erro: string };

/** Envia a imagem ao artigo `numero`; devolve o id e o Markdown, ou a mensagem para a pessoa (nunca lança). */
export async function enviarImagem(numero: string, arquivo: Blob, alt: string): Promise<ImagemEnviada> {
  if (arquivo.size > TAMANHO_MAXIMO_DA_IMAGEM) return { ok: false, erro: 'A imagem passa de 3 MB. Reduza e envie de novo.' };
  const inicio = new Uint8Array(await arquivo.slice(0, 16).arrayBuffer());
  if (tipoDaImagem(inicio) === null) return { ok: false, erro: 'Envie uma imagem PNG, JPEG, GIF ou WebP.' };
  try {
    const r = await fetch(`${rota('anexos.imagens')}?artigo=${encodeURIComponent(numero)}`, { method: 'POST', body: arquivo });
    const corpo = (await r.json().catch(() => ({}))) as { id?: unknown; erro?: unknown };
    if (r.ok && typeof corpo.id === 'string') return { ok: true, id: corpo.id, markdown: markdownDaImagem(corpo.id, alt) };
    return { ok: false, erro: typeof corpo.erro === 'string' ? corpo.erro : 'O envio falhou. Tente de novo.' };
  } catch {
    return { ok: false, erro: 'O envio falhou. Tente de novo.' };
  }
}

/** O texto alternativo, pedido a cada imagem (vazio só se a pessoa confirmar que é decorativa). */
export function pedirTextoAlternativo(): string | null {
  const alt = window.prompt('Descreva a imagem para quem não a vê (texto alternativo):', '');
  if (alt === null) return null;
  if (alt.trim() === '' && !window.confirm('Sem descrição, a imagem fica como decorativa. Continuar?')) return null;
  return alt.trim();
}
