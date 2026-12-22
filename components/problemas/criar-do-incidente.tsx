'use client';
/**
 * TELA-122 Criar problema a partir do incidente (spec 0027, RF-PB10). Todos
 * os valores vêm da prévia do servidor (`preparar_problema.copia`), nunca do
 * que a página do incidente já tem: do incidente restrito nada é copiado.
 * O diálogo fica fora de qualquer formulário da tela.
 */
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition, type FormEvent } from 'react';
import { prepararProblema, registrarProblemaNaTela } from '@/app/_acoes/problemas';
import { CampoDeEscolha, CampoDeTexto } from '@/components/atendimento/mudancas/campos';
import { ROTULOS_DA_URGENCIA, ROTULOS_DO_IMPACTO } from '@/lib/dominio/problemas/telas';
import { IMPACTOS, URGENCIAS } from '@/lib/dominio/registros/prioridade';
import { rota } from '@/lib/rotas';
import { Botao, BotaoLink } from '@/components/ui/botao';
import { Dialogo } from '@/components/ui/dialogo';
import { Faixa } from '@/components/ui/faixa';
import { AVISO_DO_RESTRITO } from './formulario-de-registro';

type Opcao = { id: number; nome: string };
type Props = { numero: string; aberto: boolean; aoFechar: () => void; servicos: Opcao[]; grupos: Opcao[] };

export function DialogoDeCriarProblema(props: Props) {
  return (
    <Dialogo aberto={props.aberto} titulo="Criar problema" aoFechar={props.aoFechar}>
      {props.aberto ? <Conteudo {...props} /> : null}
    </Dialogo>
  );
}

type Campos = { titulo: string; servicoId: string; grupoId: string; impacto: string; urgencia: string };

function Conteudo({ numero, aoFechar, servicos, grupos }: Props) {
  const router = useRouter();
  const [c, setC] = useState<Campos | null>(null);
  const [previa, setPrevia] = useState<{ id: number; restrito: boolean } | null>(null);
  const [falha, setFalha] = useState<string | null>(null);
  const [erros, setErros] = useState<Partial<Record<string, string>>>({});
  const [criado, setCriado] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const set = (nome: keyof Campos) => (v: string) => setC((x) => (x ? { ...x, [nome]: v } : x));

  useEffect(() => {
    let vivo = true;
    void prepararProblema([numero]).then((r) => {
      if (!vivo) return;
      const item = r.ok ? r.valor.itens[0] : undefined;
      if (!r.ok || !item || item.id === null || !item.pode_vincular || item.ja_tem_problema) {
        setFalha(!r.ok ? r.mensagem : item?.ja_tem_problema ? 'Este incidente já está ligado a um problema.' : 'Você não pode criar problema deste incidente.');
        return;
      }
      const copia = r.valor.copia;
      const de = (lista: Opcao[], id: number | null | undefined) => (lista.some((o) => o.id === id) ? String(id) : '');
      setPrevia({ id: item.id, restrito: item.sensivel });
      setC({
        titulo: copia?.titulo ?? '', servicoId: de(servicos, copia?.servico_id), grupoId: de(grupos, copia?.grupo_id),
        impacto: copia?.impacto ?? '', urgencia: copia?.urgencia ?? '',
      });
    });
    return () => { vivo = false; };
  }, [numero, servicos, grupos]);

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pendente || !c || !previa) return;
    const fd = new FormData();
    for (const [k, v] of Object.entries(c)) fd.set(k, v);
    fd.set('incidentes', String(previa.id));
    iniciar(async () => {
      const r = await registrarProblemaNaTela(null, fd);
      if (!r.ok) {
        setFalha(r.mensagem);
        setErros(r.campos ?? {});
        return;
      }
      setCriado(r.valor.numero ?? '');
      router.refresh();
    });
  }

  if (criado !== null) {
    return (
      <div className="flex flex-col gap-4">
        <Faixa tom="sucesso">{`${criado} registrado.`}</Faixa>
        <p><Link className="atd-link" href={rota('problema', { numero: criado })}>{`Abrir ${criado}`}</Link></p>
        <div className="acoes"><Botao onClick={aoFechar}>Fechar</Botao></div>
      </div>
    );
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={enviar} noValidate>
      <p className="t-corpo-m">Incidente <span className="t-mono-m">{numero}</span></p>
      {previa?.restrito ? <Faixa tom="alerta" viva={false}>{AVISO_DO_RESTRITO}</Faixa> : null}
      {c ? (
        <>
          <CampoDeTexto id="cp-titulo" rotulo="Título" valor={c.titulo} aoMudar={set('titulo')} erro={erros.titulo} obrigatorio />
          <CampoDeEscolha id="cp-servico" rotulo="Serviço afetado" valor={c.servicoId} aoMudar={set('servicoId')} erro={erros.servicoId}
            opcoes={[['', 'Escolha o serviço'], ...servicos.map((s) => [String(s.id), s.nome] as [string, string])]} />
          <CampoDeEscolha id="cp-grupo" rotulo="Grupo responsável" valor={c.grupoId} aoMudar={set('grupoId')} erro={erros.grupoId} obrigatorio
            opcoes={[['', 'Escolha o grupo'], ...grupos.map((g) => [String(g.id), g.nome] as [string, string])]} />
          <CampoDeEscolha id="cp-impacto" rotulo="Impacto" valor={c.impacto} aoMudar={set('impacto')} erro={erros.impacto} obrigatorio
            opcoes={[['', 'Escolha o impacto'], ...IMPACTOS.map((i) => [i, ROTULOS_DO_IMPACTO[i]!] as [string, string])]} />
          <CampoDeEscolha id="cp-urgencia" rotulo="Urgência" valor={c.urgencia} aoMudar={set('urgencia')} erro={erros.urgencia} obrigatorio
            opcoes={[['', 'Escolha a urgência'], ...URGENCIAS.map((u) => [u, ROTULOS_DA_URGENCIA[u]!] as [string, string])]} />
        </>
      ) : falha ? null : <p className="ajuda">Carregando os dados do incidente.</p>}
      {falha ? <Faixa tom="critico">{falha}</Faixa> : null}
      <div className="acoes">
        <BotaoLink tipo="terciario" href={`${rota('problemas.registrar')}?incidentes=${numero}`}>Abrir formulário completo</BotaoLink>
        {c ? <Botao type="submit" tipo="primario" carregando={pendente}>Criar problema</Botao> : null}
      </div>
    </form>
  );
}
