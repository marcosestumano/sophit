'use client'

import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Check, Minus, Plus, Square, X } from 'lucide-react'
import { Sheet } from '@/components/app/Sheet'
import { createClient } from '@/lib/supabase/client'
import { dateKey } from '@/lib/dates'
import { mmss } from '@/lib/alerta'
import { LIMITE_SESSAO_SEG, duracaoTexto, faltaMigration, segundosDesde } from '@/lib/sessao'

/*
 * Sessão de treino: "Iniciar treino" grava o horário de início em treino_sessoes,
 * "Finalizar" grava o fim. O relógio é calculado a partir do início salvo no banco,
 * então continua certo com a tela bloqueada, recarregando ou trocando de aparelho.
 */

export interface SessaoAtiva { id: string; treino_id: string; titulo: string; iniciado_em: string }
type TreinoRef = { id: string; titulo: string }

interface Ctx {
  sessao: SessaoAtiva | null
  /** Inicia (ou retoma, se já for este) o treino. Retorna true se ficou em andamento. */
  iniciar: (treino: TreinoRef) => Promise<boolean>
  /** Abre a confirmação de finalizar. */
  finalizar: () => void
  erro: string | null
  /** Aviso "treino concluído" mostrado por alguns segundos após finalizar */
  concluido: { titulo: string; seg: number } | null
  fecharConcluido: () => void
}

const SessaoCtx = createContext<Ctx | null>(null)
const SEM_PROVIDER: Ctx = { sessao: null, iniciar: async () => false, finalizar: () => {}, erro: null, concluido: null, fecharConcluido: () => {} }

export function useSessaoTreino() {
  return useContext(SessaoCtx) ?? SEM_PROVIDER
}

type Painel = { modo: 'finalizar' } | { modo: 'outro'; pedido: TreinoRef }

export function SessaoTreinoProvider({ userId, children }: { userId: string; children: React.ReactNode }) {
  const router = useRouter()
  const [sessao, setSessao] = useState<SessaoAtiva | null>(null)
  const [painel, setPainel] = useState<Painel | null>(null)
  const [concluido, setConcluido] = useState<{ titulo: string; seg: number } | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  const carregarAberta = useCallback(async () => {
    const { data, error } = await createClient().from('treino_sessoes')
      .select('id, treino_id, iniciado_em, treinos(titulo)')
      .eq('user_id', userId).is('finalizado_em', null)
      .order('iniciado_em', { ascending: false }).limit(1)
    if (error) { if (!faltaMigration(error.message)) console.error('treino_sessoes:', error.message); return null }
    const s = data?.[0] as any
    const ativa = s ? { id: s.id, treino_id: s.treino_id, iniciado_em: s.iniciado_em, titulo: s.treinos?.titulo ?? 'Treino' } : null
    setSessao(ativa)
    return ativa as SessaoAtiva | null
  }, [userId])

  // Retoma um treino em andamento ao abrir o app
  useEffect(() => { carregarAberta() }, [carregarAberta])

  useEffect(() => {
    if (!concluido) return
    const id = setTimeout(() => setConcluido(null), 6000)
    return () => clearTimeout(id)
  }, [concluido])

  const iniciar = useCallback(async (treino: TreinoRef) => {
    setErro(null)
    if (sessao?.treino_id === treino.id) return true
    if (sessao) { setPainel({ modo: 'outro', pedido: treino }); return false }

    const { data, error } = await createClient().from('treino_sessoes')
      .insert({ user_id: userId, treino_id: treino.id, data: dateKey(), iniciado_em: new Date().toISOString() })
      .select('id, treino_id, iniciado_em').single()
    if (error) {
      // Já existe uma aberta (ex.: iniciada em outro aparelho): retoma ela
      if (error.code === '23505') {
        const aberta = await carregarAberta()
        if (aberta && aberta.treino_id !== treino.id) setPainel({ modo: 'outro', pedido: treino })
        return aberta?.treino_id === treino.id
      }
      setErro(faltaMigration(error.message)
        ? 'Cronômetro indisponível: falta atualizar o banco (migration 009).'
        : 'Não foi possível iniciar o cronômetro. Confira a conexão e tente de novo.')
      return false
    }
    setSessao({ ...data, titulo: treino.titulo } as SessaoAtiva)
    return true
  }, [sessao, userId, carregarAberta])

  async function concluir(fimIso: string, ajustada: boolean) {
    if (!sessao) return
    const { error } = await createClient().from('treino_sessoes')
      .update({ finalizado_em: fimIso, duracao_ajustada: ajustada }).eq('id', sessao.id)
    if (error) { setErro('Não foi possível finalizar. Confira a conexão e tente de novo.'); return }
    setConcluido({ titulo: sessao.titulo, seg: segundosDesde(sessao.iniciado_em, new Date(fimIso).getTime()) })
    setSessao(null)
    setPainel(null)
    router.refresh()
  }

  async function descartar() {
    if (!sessao) return
    const { error } = await createClient().from('treino_sessoes').delete().eq('id', sessao.id)
    if (error) { setErro('Não foi possível descartar. Tente de novo.'); return }
    setSessao(null)
    setPainel(null)
  }

  const finalizar = useCallback(() => setPainel({ modo: 'finalizar' }), [])

  return (
    <SessaoCtx.Provider value={{ sessao, iniciar, finalizar, erro, concluido, fecharConcluido: () => setConcluido(null) }}>
      {children}
      <FinalizarSheet
        painel={painel} sessao={sessao}
        onClose={() => setPainel(null)}
        onConcluir={concluir}
        onDescartar={descartar}
      />
    </SessaoCtx.Provider>
  )
}

/** Hook do relógio: segundos desde o início, atualizado a cada segundo. */
export function useRelogio(iniciadoEm: string | null | undefined) {
  const [seg, setSeg] = useState(() => (iniciadoEm ? segundosDesde(iniciadoEm) : 0))
  useEffect(() => {
    if (!iniciadoEm) return
    setSeg(segundosDesde(iniciadoEm))
    const id = setInterval(() => setSeg(segundosDesde(iniciadoEm)), 1000)
    return () => clearInterval(id)
  }, [iniciadoEm])
  return seg
}

/**
 * Barra "Treino em andamento" no topo da tela, em qualquer aba.
 * Fica no fluxo do layout (não flutua), então nunca cobre conteúdo.
 */
export function BarraSessao() {
  const { sessao, finalizar, erro, concluido, fecharConcluido } = useSessaoTreino()
  const seg = useRelogio(sessao?.iniciado_em)

  if (concluido && !sessao) {
    return (
      <div className="px-3 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 lg:pt-3 lg:px-6" aria-live="polite">
        <div className="max-w-2xl mx-auto rounded-2xl bg-card border border-border flex items-center gap-3 px-3 py-2.5">
          <span className="h-10 w-10 rounded-full bg-dieta text-white flex items-center justify-center flex-shrink-0"><Check className="h-5 w-5" strokeWidth={2.25} /></span>
          <p className="flex-1 min-w-0 text-foreground">
            <span className="block text-xs font-medium text-muted-foreground truncate">{concluido.titulo} concluído</span>
            <span className="block text-lg leading-tight">Treino feito em {duracaoTexto(concluido.seg)}. Bom trabalho!</span>
          </p>
          <button onClick={() => fecharConcluido()} className="press h-11 w-11 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted" aria-label="Fechar">
            <X className="h-5 w-5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    )
  }

  if (!sessao) {
    if (!erro) return null
    return (
      <div className="px-3 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 lg:pt-3 lg:px-6">
        <p role="alert" className="max-w-2xl mx-auto form-error rounded-2xl border border-border bg-card px-4 py-3">{erro}</p>
      </div>
    )
  }

  const esquecido = seg > LIMITE_SESSAO_SEG
  return (
    <div className="px-3 pt-[max(env(safe-area-inset-top),0.5rem)] pb-2 lg:pt-3 lg:px-6" role="timer" aria-live="off">
      <div className="max-w-2xl mx-auto rounded-2xl bg-foreground text-background flex items-center gap-3 pl-4 pr-2 py-2">
        <Link href={`/dashboard/treinos?t=${sessao.treino_id}`} className="flex-1 min-w-0 flex items-center gap-3">
          <span className="relative flex h-2.5 w-2.5 flex-shrink-0" aria-hidden="true">
            {!esquecido && <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-75 animate-ping motion-reduce:animate-none" />}
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-primary" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-medium opacity-70 truncate">
              {esquecido ? 'Esqueceu de finalizar?' : 'Treino em andamento'} · {sessao.titulo}
            </span>
            <span className="block text-2xl leading-none tracking-[-0.03em] tabular-nums">{mmss(seg)}</span>
          </span>
        </Link>
        <button onClick={finalizar}
          className="press h-11 px-4 rounded-full bg-background text-foreground text-sm font-medium flex items-center gap-2 flex-shrink-0">
          <Square className="h-3.5 w-3.5 fill-current" /> Finalizar
        </button>
      </div>
      {erro && <p role="alert" className="max-w-2xl mx-auto form-error mt-2 px-1">{erro}</p>}
    </div>
  )
}

function FinalizarSheet({ painel, sessao, onClose, onConcluir, onDescartar }: {
  painel: Painel | null; sessao: SessaoAtiva | null
  onClose: () => void
  onConcluir: (fimIso: string, ajustada: boolean) => Promise<void>
  onDescartar: () => Promise<void>
}) {
  const seg = useRelogio(sessao?.iniciado_em)
  const esquecido = seg > LIMITE_SESSAO_SEG
  const [minutos, setMinutos] = useState(60)
  const [salvando, setSalvando] = useState(false)
  useEffect(() => { if (painel) { setMinutos(60); setSalvando(false) } }, [painel])

  if (!painel || !sessao) return null

  async function confirmar() {
    if (!sessao) return
    setSalvando(true)
    const fim = esquecido
      ? new Date(new Date(sessao.iniciado_em).getTime() + minutos * 60_000).toISOString()
      : new Date().toISOString()
    await onConcluir(fim, esquecido)
    setSalvando(false)
  }

  async function descartar() {
    setSalvando(true)
    await onDescartar()
    setSalvando(false)
  }

  return (
    <Sheet open onClose={onClose} title={painel.modo === 'outro' ? 'Treino em andamento' : 'Finalizar treino'}
      footer={
        <div className="space-y-2">
          <button onClick={confirmar} disabled={salvando} className="btn-primary w-full h-12">
            <Check className="h-5 w-5" strokeWidth={2} /> {salvando ? 'Salvando…' : `Finalizar ${sessao.titulo}`}
          </button>
          <button onClick={onClose} disabled={salvando} className="btn-secondary w-full h-12">Continuar treinando</button>
        </div>
      }>
      {painel.modo === 'outro' && (
        <p className="text-muted-foreground mb-4">
          O treino <span className="text-foreground font-medium">{sessao.titulo}</span> ainda está em andamento.
          Finalize ele antes de iniciar <span className="text-foreground font-medium">{painel.pedido.titulo}</span>.
        </p>
      )}

      {esquecido ? (
        <>
          <p className="text-muted-foreground text-center">
            O cronômetro ficou aberto por {duracaoTexto(seg)}. Quanto tempo o treino durou de verdade?
          </p>
          <div className="flex items-center justify-center gap-5 mt-5 mb-2">
            <button onClick={() => setMinutos(m => Math.max(5, m - 5))} className="press h-12 w-12 rounded-full border border-border flex items-center justify-center hover:bg-muted" aria-label="Menos 5 minutos">
              <Minus className="h-5 w-5" strokeWidth={1.75} />
            </button>
            <span className="min-w-[140px] text-center text-[44px] leading-none tracking-[-0.04em] tabular-nums text-foreground">{minutos} min</span>
            <button onClick={() => setMinutos(m => Math.min(240, m + 5))} className="press h-12 w-12 rounded-full border border-border flex items-center justify-center hover:bg-muted" aria-label="Mais 5 minutos">
              <Plus className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>
          <p className="text-center text-sm text-muted-foreground">Seu profissional verá que a duração foi informada por você.</p>
        </>
      ) : (
        <div className="text-center">
          <p className="text-xs font-medium text-muted-foreground">Tempo de treino</p>
          <p className="text-[56px] leading-none tracking-[-0.04em] tabular-nums text-foreground mt-1">{mmss(seg)}</p>
        </div>
      )}

      <button onClick={descartar} disabled={salvando} className="link-rose mx-auto mt-5 flex min-h-[44px] items-center text-sm">
        Iniciei sem querer · descartar
      </button>
    </Sheet>
  )
}
