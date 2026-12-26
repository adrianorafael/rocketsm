import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ICONES_DE_CATEGORIA,
  ROTULOS_DOS_ICONES,
  iconeDeCategoria,
  slugDoPortalValido,
  slugSugerido,
  mensagemDaRecusaDoCatalogo,
} from '@/lib/dominio/catalogo/administracao'
import { iconeConhecido } from '@/components/ui/icone'

const LEITURAS = readFileSync('supabase/migrations/20270111100100_cria_leituras_da_administracao_do_catalogo.sql', 'utf8')

describe('CT-CA05 ícones da categoria', () => {
  it('a lista do banco é a mesma, na mesma ordem', () => {
    const corpo = /function privado\.icones_de_categoria\(\)[\s\S]*?select array\[([\s\S]*?)\];/.exec(LEITURAS)
    expect(corpo).not.toBeNull()
    const doBanco = [...(corpo?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1])
    expect(doBanco).toEqual([...ICONES_DE_CATEGORIA])
  })
  it('todo ícone existe no componente e tem rótulo', () => {
    for (const icone of ICONES_DE_CATEGORIA) {
      expect(iconeConhecido(icone)).toBe(icone)
      expect(ROTULOS_DOS_ICONES[icone].length).toBeGreaterThan(0)
    }
  })
  it('iconeDeCategoria só aceita a lista', () => {
    expect(iconeDeCategoria('laptop')).toBe('laptop')
    expect(iconeDeCategoria('skull')).toBeNull()
    expect(iconeDeCategoria(null)).toBeNull()
    expect(iconeDeCategoria(undefined)).toBeNull()
  })
})

describe('slug do portal (C9)', () => {
  it.each([
    ['rh', true],
    ['portal-de-ti', true],
    ['a1-b2', true],
    ['novo', false],
    ['', false],
    ['Portal', false],
    ['-rh', false],
    ['rh-', false],
    ['r--h', false],
    ['á', false],
    ['a'.repeat(60), true],
    ['a'.repeat(61), false],
  ])('%s é %s', (slug, valido) => {
    expect(slugDoPortalValido(slug)).toBe(valido)
  })
  it('sugere o slug pelo nome', () => {
    expect(slugSugerido('Portal de Recursos Humanos')).toBe('portal-de-recursos-humanos')
    expect(slugSugerido('  Ação & Serviços!  ')).toBe('acao-servicos')
    expect(slugSugerido('x'.repeat(59) + ' y')).toBe('x'.repeat(59))
  })
})

describe('mensagens da recusa do catálogo', () => {
  it.each([
    ['42501', null, 'permissão'],
    ['40001', 'versao', 'Alguém alterou'],
    ['40P01', null, 'Tente de novo'],
    ['55P03', null, 'Tente de novo'],
    ['P0002', 'item', 'Não encontramos'],
    ['23514', 'requisitos:categoria,formulario', 'uma categoria ativa; um formulário publicado'],
    ['23514', 'requisitos:desconhecido', 'falta: desconhecido.'],
    ['23514', 'definicao:3:referencia', 'pergunta 3'],
    ['23505', 'slug', 'já é de outro portal'],
    ['23505', 'slug_antigo', 'redirecionando'],
    ['23505', null, 'Tente de novo'],
    ['22023', 'icone', 'ícone da lista'],
    ['22023', 'nova', 'Confira os campos'],
    ['23514', 'lote', 'demonstração'],
    ['23514', undefined, 'O banco recusou'],
  ])('%s %s', (estado, detalhe, trecho) => {
    expect(mensagemDaRecusaDoCatalogo(estado, detalhe)).toContain(trecho)
  })
  it('o que não é recusa conhecida fica nulo', () => {
    expect(mensagemDaRecusaDoCatalogo('XX000', null)).toBeNull()
  })
})
