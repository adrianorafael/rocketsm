/**
 * Modelos para começar um artigo (spec 0035, RF-BC23): texto fixo, sem Zod
 * (o editor importa). Cada um usa só a sintaxe que o leitor desenha.
 */
export const MODELOS_DE_ARTIGO = [
  {
    id: 'procedimento', rotulo: 'Procedimento do time',
    texto: '# Objetivo\n\nO que este procedimento resolve.\n\n# Quando usar\n\n- Situação 1\n\n# Passo a passo\n\n1. Primeiro passo\n2. Segundo passo\n\n> [!WARNING]\n> O que não fazer.\n\n# Como conferir\n\n- [ ] Conferência 1',
  },
  {
    id: 'orientacao', rotulo: 'Orientação ao usuário',
    texto: '# Para que serve\n\nExplique em uma frase.\n\n# Como fazer\n\n1. Primeiro passo\n2. Segundo passo\n\n> [!TIP]\n> Uma dica que poupa tempo.\n\n# Se não funcionar\n\nAbra um chamado pelo portal.',
  },
  {
    id: 'solucao', rotulo: 'Solução de problema',
    texto: '# Sintoma\n\nO que a pessoa vê.\n\n# Causa\n\nPor que acontece.\n\n# Solução\n\n1. Primeiro passo\n2. Segundo passo\n\n<details>\n<summary>Detalhes técnicos</summary>\n\nRegistros, versões e comandos.\n</details>',
  },
  {
    id: 'politica', rotulo: 'Política',
    texto: '# Objetivo\n\n# Abrangência\n\n# Regras\n\n1. Regra 1\n\n# Responsáveis\n\n| Papel | Responsabilidade |\n| --- | --- |\n| | |\n\n# Vigência\n\n> [!IMPORTANT]\n> Data de início e de revisão.',
  },
] as const;
