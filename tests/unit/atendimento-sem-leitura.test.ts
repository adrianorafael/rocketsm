// Quem vê o incidente sem o atendimento interno (spec 0023, G0023-06;
// R0231-02): o convite e o link do portal só para quem é solicitante, e
// nunca para o início, que devolveria a pessoa ao console.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { SemLeituraInterna } from '@/components/atendimento/sem-leitura-interna';

const html = (ehSolicitante: boolean, portal: string | null) => renderToStaticMarkup(createElement(SemLeituraInterna, { ehSolicitante, portal }));

describe('R0231-02', () => {
  test('solicitante: "Ver no portal" vai ao portal de entrada', () => {
    const s = html(true, 'ti');
    expect(s).toContain('Ver no portal');
    expect(s).toContain('href="/portais/ti"');
    expect(s).toContain('Acompanhe o seu pedido pelo portal.');
  });

  test('quem não pediu nada não recebe link nem convite', () => {
    const s = html(false, 'ti');
    expect(s).toContain('Você pode ver este incidente, mas não o atendimento interno.');
    expect(s).not.toContain('<a ');
    expect(s).not.toContain('portal');
  });

  test('sem portal, sem link', () => {
    expect(html(true, null)).not.toContain('<a ');
  });
});
