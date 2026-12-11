'use client';
/**
 * Formulário da TELA-007 (cadastro do aplicativo autenticador, quadro
 * 73:10191). Spec 0019, RF-G08 a RF-G10: os três passos, o QR code, a chave
 * para digitar e o código de 6 dígitos. O QR é a imagem SVG em `data:` que o
 * servidor conferiu (`imagemDoQr`); a CSP aceita `data:` em `img-src`. A
 * chave só vai à área de transferência pelo botão; o fator verificado é
 * escolhido no servidor, nenhum id sai daqui.
 */
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { cadastrarSegundoFator } from '@/app/_acoes/autenticacao';
import { Botao } from '@/components/ui/botao';
import { Icone } from '@/components/ui/icone';
import { ErroDeCampo } from './comum';

export function FormularioCadastroFator({ qr, chave, voltar }: { qr: string; chave: string; voltar: string | null }) {
  const [estado, despachar, pendente] = useActionState(cadastrarSegundoFator, null);
  const [copiada, setCopiada] = useState<'sim' | 'falhou' | null>(null);
  const codigoRef = useRef<HTMLInputElement>(null);
  const erro = estado && !estado.ok ? (estado.campos?.codigo ?? estado.mensagem) : null;

  useEffect(() => {
    if (!estado || estado.ok || !codigoRef.current) return;
    codigoRef.current.value = '';
    codigoRef.current.focus();
  }, [estado]);

  function aoEnviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => despachar(fd));
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(chave);
      setCopiada('sim');
    } catch {
      setCopiada('falhou');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="flex flex-col gap-2" aria-labelledby="passo-1">
        <h2 className="t-titulo-4" id="passo-1">1. Abra o aplicativo autenticador no celular</h2>
        <p className="t-corpo-m text-texto-secundario">Serve qualquer aplicativo compatível com o padrão TOTP. Se ainda não tem um, instale antes de continuar.</p>
      </section>
      <section className="flex flex-col gap-3" aria-labelledby="passo-2">
        <h2 className="t-titulo-4" id="passo-2">2. Leia o QR code com o aplicativo</h2>
        <div className="qr-do-fator">
          {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava atributo style, recusado pela CSP (spec 0015); a imagem é um data: já conferido no servidor */}
          <img src={qr} alt="QR code para o aplicativo autenticador" width={162} height={162} />
        </div>
        <p className="t-corpo-m text-texto-secundario">Não consegue ler o código? Digite esta chave no aplicativo:</p>
        <p className="chave-do-fator" id="chave-do-fator">{chave}</p>
        <button type="button" className="link-acesso gap-2" onClick={copiar} aria-describedby="chave-do-fator">
          <Icone nome="copy" tamanho={16} />
          Copiar chave
        </button>
        <p className="t-legenda text-texto-secundario" role="status">
          {copiada === 'sim' ? 'Chave copiada.' : copiada === 'falhou' ? 'Não foi possível copiar. Selecione a chave e copie.' : ''}
        </p>
      </section>
      <form className="flex flex-col gap-5" noValidate onSubmit={aoEnviar} aria-label="Ativar a verificação em duas etapas">
        {voltar ? <input type="hidden" name="voltar" value={voltar} /> : null}
        <h2 className="t-titulo-4" id="passo-3">3. Digite o código de 6 dígitos que o aplicativo mostra</h2>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="codigo">Código de verificação</label>
          <input
            ref={codigoRef}
            id="codigo"
            name="codigo"
            className="controle"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            autoFocus
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? 'erro-codigo' : undefined}
          />
          {erro ? <ErroDeCampo id="erro-codigo" texto={erro} /> : null}
        </div>
        <Botao tipo="primario" type="submit" largo carregando={pendente}>{pendente ? 'Ativando' : 'Ativar verificação em duas etapas'}</Botao>
      </form>
    </div>
  );
}
