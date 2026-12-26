'use client';
/** Bloco "Senha" da TELA-026 (spec 0030, RF-CP20). Sem `maxLength` nas senhas. */
import { useRef, useState, type FormEvent } from 'react';
import { trocarSenhaDaConta } from '@/app/_acoes/conta-seguranca';
import { ErroDeCampo } from '@/components/acesso/comum';
import { useAcaoReautenticada } from '@/components/administracao/reautenticacao';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { rota } from '@/lib/rotas';

const CAMPOS = [
  { nome: 'senhaAtual', rotulo: 'Senha atual', preenchimento: 'current-password' }, // scan-secrets:allow (nome de campo)
  { nome: 'senha', rotulo: 'Nova senha', preenchimento: 'new-password' }, // scan-secrets:allow (nome de campo)
  { nome: 'confirmacao', rotulo: 'Repetir a nova senha', preenchimento: 'new-password' }, // scan-secrets:allow (nome de campo)
] as const;

export function TrocaDeSenha() {
  const formulario = useRef<HTMLFormElement>(null);
  const [erros, setErros] = useState<Partial<Record<string, string>>>({});
  const [aviso, setAviso] = useState<{ tom: 'sucesso' | 'critico'; texto: string } | null>(null);
  const { executar, pendente } = useAcaoReautenticada(trocarSenhaDaConta, (e) => {
    if (e.ok) {
      setErros({});
      formulario.current?.reset();
      setAviso({ tom: 'sucesso', texto: 'Senha trocada. As outras sessões foram encerradas.' });
      return;
    }
    setErros(e.campos ?? {});
    setAviso(e.campos ? null : { tom: 'critico', texto: e.mensagem });
  }, rota('perfil.seguranca'));

  function aoEnviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (pendente) return;
    setAviso(null);
    executar(() => new FormData(formulario.current!));
  }

  return (
    <section className="cartao cartao-p flex flex-col gap-4" aria-labelledby="bloco-senha">
      <h2 className="t-titulo-4" id="bloco-senha">Senha</h2>
      {aviso ? <Faixa tom={aviso.tom}>{aviso.texto}</Faixa> : null}
      <form ref={formulario} className="flex flex-col gap-4" noValidate onSubmit={aoEnviar} aria-label="Trocar senha">
        {CAMPOS.map((c) => (
          <div className="campo" key={c.nome}>
            <label className="campo-rotulo" htmlFor={c.nome}>{c.rotulo}</label>
            <input
              id={c.nome} name={c.nome} type="password" className="controle" autoComplete={c.preenchimento} required
              aria-invalid={erros[c.nome] ? true : undefined}
              aria-describedby={erros[c.nome] ? `erro-${c.nome}` : c.nome === 'senha' ? 'regra-senha' : undefined} // scan-secrets:allow (ids de elemento)
            />
            {erros[c.nome] ? <ErroDeCampo id={`erro-${c.nome}`} texto={erros[c.nome]!} /> : null}
            {c.nome === 'senha' ? <p className="ajuda" id="regra-senha">Mínimo de 12 caracteres.</p> : null}
          </div>
        ))}
        <div><Botao tipo="primario" type="submit" carregando={pendente}>{pendente ? 'Salvando' : 'Trocar senha'}</Botao></div>
      </form>
    </section>
  );
}
