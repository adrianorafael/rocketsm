'use client';
/**
 * Formulário da TELA-007 (cadastro do aplicativo autenticador, quadros
 * 73:10009 e 117:47984). Spec 0019, RF-G08 a RF-G10, com a revisão:
 *
 *   - achado 4: o cadastro só começa por POST. `CadastroDoFator` mostra o
 *     primeiro passo e o botão "Começar" (Server Action
 *     `comecarCadastroDoSegundoFator`); o QR e a chave chegam no estado da
 *     ação e só então os três passos aparecem;
 *   - achado 7: a chave em grupos de quatro (o botão copia sem espaços), o
 *     exemplo "000 000" e a ajuda "O código muda a cada 30 segundos." no
 *     campo, os títulos dos passos no corpo em negrito do quadro;
 *   - reconferência (PEND-227): "Copiar chave" ao lado da chave a partir de
 *     `md` (a quebra `sm` não existe no tema: `--breakpoint-sm: initial` na
 *     seção A de app/globals.css), como nos quadros 73:10009 e 73:10182; o
 *     código digitado fica no campo depois do erro (quadros 73:10182 e
 *     73:10274), com o foco de volta nele.
 *
 * O QR é a imagem SVG em `data:` que o servidor conferiu (`imagemDoQr`); a
 * CSP aceita `data:` em `img-src`. O fator verificado é escolhido no
 * servidor, nenhum id sai daqui.
 */
import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from 'react';
import { cadastrarSegundoFator, comecarCadastroDoSegundoFator } from '@/app/_acoes/autenticacao';
import { chaveEmGrupos } from '@/lib/dominio/chave-do-fator';
import { Botao } from '@/components/ui/botao';
import { Faixa } from '@/components/ui/faixa';
import { Icone } from '@/components/ui/icone';
import { ErroDeCampo } from './comum';

function PassoUm() {
  return (
    <section className="flex flex-col gap-2" aria-labelledby="passo-1">
      <h2 className="t-corpo-g-forte" id="passo-1">1. Abra o aplicativo autenticador no celular</h2>
      <p className="t-corpo-m text-texto-secundario">Serve qualquer aplicativo compatível com o padrão TOTP. Se ainda não tem um, instale antes de continuar.</p>
    </section>
  );
}

/** O primeiro passo e o "Começar"; depois do POST, os três passos com o QR. */
export function CadastroDoFator({ voltar }: { voltar: string | null }) {
  const [inicio, comecar, preparando] = useActionState(comecarCadastroDoSegundoFator, null);
  if (inicio?.tipo === 'cadastro') return <FormularioCadastroFator qr={inicio.qr} chave={inicio.chave} voltar={voltar} />;
  return (
    <div className="flex flex-col gap-6">
      <PassoUm />
      <p className="t-corpo-m text-texto-secundario">Com o aplicativo aberto, comece: o FeedSM mostra o QR code e a chave da sua conta.</p>
      {inicio?.tipo === 'erro' ? <Faixa tom="critico">{inicio.mensagem}</Faixa> : null}
      <form action={comecar} aria-label="Começar o cadastro do aplicativo autenticador">
        {voltar ? <input type="hidden" name="voltar" value={voltar} /> : null}
        <Botao tipo="primario" type="submit" largo carregando={preparando} autoFocus>{preparando ? 'Preparando' : 'Começar'}</Botao>
      </form>
    </div>
  );
}

export function FormularioCadastroFator({ qr, chave, voltar }: { qr: string; chave: string; voltar: string | null }) {
  const [estado, despachar, pendente] = useActionState(cadastrarSegundoFator, null);
  const [copiada, setCopiada] = useState<'sim' | 'falhou' | null>(null);
  const codigoRef = useRef<HTMLInputElement>(null);
  const erro = estado && !estado.ok ? (estado.campos?.codigo ?? estado.mensagem) : null;

  useEffect(() => {
    if (!estado || estado.ok || !codigoRef.current) return;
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
      <PassoUm />
      <section className="flex flex-col gap-3" aria-labelledby="passo-2">
        <h2 className="t-corpo-g-forte" id="passo-2">2. Leia o QR code com o aplicativo</h2>
        <div className="qr-do-fator">
          {/* eslint-disable-next-line @next/next/no-img-element -- next/image grava atributo style, recusado pela CSP (spec 0015); a imagem é um data: já conferido no servidor */}
          <img src={qr} alt="QR code para o aplicativo autenticador" width={162} height={162} />
        </div>
        <p className="t-corpo-m text-texto-secundario">Não consegue ler o código? Digite esta chave no aplicativo:</p>
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
          <p className="chave-do-fator" id="chave-do-fator">{chaveEmGrupos(chave)}</p>
          <button type="button" className="link-acesso gap-2" onClick={copiar} aria-describedby="chave-do-fator">
            <Icone nome="copy" tamanho={16} />
            Copiar chave
          </button>
        </div>
        <p className="t-legenda text-texto-secundario" role="status">
          {copiada === 'sim' ? 'Chave copiada.' : copiada === 'falhou' ? 'Não foi possível copiar. Selecione a chave e copie.' : ''}
        </p>
      </section>
      <form className="flex flex-col gap-5" noValidate onSubmit={aoEnviar} aria-label="Ativar a verificação em duas etapas">
        {voltar ? <input type="hidden" name="voltar" value={voltar} /> : null}
        <h2 className="t-corpo-g-forte" id="passo-3">3. Digite o código de 6 dígitos que o aplicativo mostra</h2>
        <div className="campo">
          <label className="campo-rotulo" htmlFor="codigo">Código de verificação</label>
          <input
            ref={codigoRef}
            id="codigo"
            name="codigo"
            className="controle"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="000 000"
            maxLength={7}
            required
            autoFocus
            aria-invalid={erro ? true : undefined}
            aria-describedby={erro ? 'erro-codigo ajuda-codigo' : 'ajuda-codigo'}
          />
          {erro ? <ErroDeCampo id="erro-codigo" texto={erro} /> : null}
          <p className="ajuda" id="ajuda-codigo">O código muda a cada 30 segundos.</p>
        </div>
        <Botao tipo="primario" type="submit" largo carregando={pendente}>{pendente ? 'Ativando' : 'Ativar verificação em duas etapas'}</Botao>
      </form>
    </div>
  );
}
