'use client'

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { Heart, Repeat, Sparkles, Sunrise, Target, TrendingUp, Trophy, X } from 'lucide-react'
import { useDescanso } from '@/components/treinos/Descanso'
import { cn } from '@/lib/utils'
import { dateKey } from '@/lib/dates'
import { gravarLocal, lerLocal } from '@/lib/alerta'
import { hash, type Incentivo, type TomIncentivo } from '@/lib/incentivo'

/*
 * Card flutuante de incentivo (registro de carga).
 * Um só para o app inteiro: cada nova mensagem substitui a anterior.
 * Entra deslizando, fica o tempo de leitura e some aos poucos (fade lento).
 */

const ESTILO: Record<TomIncentivo, { icon: any; cor: string; fundo: string }> = {
  lembrete: { icon: TrendingUp, cor: 'text-dieta', fundo: 'bg-green-100 dark:bg-green-900/30' },
  subiu: { icon: TrendingUp, cor: 'text-dieta', fundo: 'bg-green-100 dark:bg-green-900/30' },
  recorde: { icon: Trophy, cor: 'text-[var(--rose-text)]', fundo: 'bg-[rgba(232,121,159,0.15)]' },
  manteve: { icon: Repeat, cor: 'text-muted-foreground', fundo: 'bg-muted' },
  plato: { icon: Target, cor: 'text-amber-600 dark:text-amber-400', fundo: 'bg-amber-100 dark:bg-amber-900/30' },
  desceu: { icon: Heart, cor: 'text-[var(--rose-text)]', fundo: 'bg-[rgba(232,121,159,0.15)]' },
  primeira: { icon: Sparkles, cor: 'text-[var(--rose-text)]', fundo: 'bg-[rgba(232,121,159,0.15)]' },
  retorno: { icon: Sunrise, cor: 'text-[var(--rose-text)]', fundo: 'bg-[rgba(232,121,159,0.15)]' },
}

// ── Frequência: o card aparece de vez em quando, não em todo treino ──────
/** Chance de aparecer por situação (0 a 1). Recorde sempre aparece. */
const CHANCE: Record<TomIncentivo, number> = {
  recorde: 1,
  retorno: 0.8,
  plato: 0.5,
  subiu: 0.5,
  primeira: 0.4,
  desceu: 0.25,
  lembrete: 0.2,
  manteve: 0.15,
}
/** Máximo de cards por dia (recorde não conta). */
const LIMITE_DIA = 3
/** Intervalo mínimo entre dois cards (recorde ignora). */
const INTERVALO_MS = 4 * 60 * 1000
const CHAVE_FREQ = 'sophit:incentivo'

interface Registro { dia: string; total: number; ultimoEm: number; exercicios: string[] }

/**
 * Decide se o card aparece agora e já registra.
 * O sorteio é fixo por exercício + dia + situação: reabrir o exercício não "rola o dado" de novo.
 */
function deveMostrar(inc: Incentivo, exercicio: string): boolean {
  const dia = dateKey()
  const salvo = lerLocal<Registro>(CHAVE_FREQ)
  const r: Registro = salvo?.dia === dia ? salvo : { dia, total: 0, ultimoEm: 0, exercicios: [] }
  const chaveEx = `${exercicio}|${inc.tom === 'recorde' ? 'recorde' : 'msg'}`

  // Cada exercício mostra no máximo 1 mensagem por dia (+ 1 de recorde)
  if (r.exercicios.includes(chaveEx)) return false

  if (inc.tom !== 'recorde') {
    if (r.total >= LIMITE_DIA) return false
    if (Date.now() - r.ultimoEm < INTERVALO_MS) return false
    if (hash(`${exercicio}|${dia}|${inc.tom}`) % 100 >= CHANCE[inc.tom] * 100) return false
  }

  gravarLocal(CHAVE_FREQ, {
    dia,
    total: r.total + (inc.tom === 'recorde' ? 0 : 1),
    ultimoEm: Date.now(),
    exercicios: [...r.exercicios, chaveEx],
  })
  return true
}

/** Duração do fade de saída (ms). */
const SAIDA_MS = 900

/** Tempo na tela: ~250 ms por palavra, entre 4 e 9 segundos. */
function tempoLeitura(texto: string) {
  return Math.min(9000, Math.max(4000, texto.split(/\s+/).length * 250))
}

type Fase = 'entrando' | 'visivel' | 'saindo'

const IncentivoCtx = createContext<{ mostrar: (i: Incentivo, exercicio: string) => void } | null>(null)

export function IncentivoProvider({ children }: { children: React.ReactNode }) {
  const descanso = useDescanso()
  const [item, setItem] = useState<{ id: number; inc: Incentivo } | null>(null)
  const [fase, setFase] = useState<Fase>('entrando')
  const [pausado, setPausado] = useState(false)
  const seq = useRef(0)

  const mostrar = useCallback((inc: Incentivo, exercicio: string) => {
    if (!deveMostrar(inc, exercicio)) return
    seq.current += 1
    setItem({ id: seq.current, inc })
    setFase('entrando')
    setPausado(false)
  }, [])

  // entrando → visível no próximo quadro (dispara a transição de entrada)
  useEffect(() => {
    if (fase !== 'entrando' || !item) return
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setFase('visivel')))
    return () => cancelAnimationFrame(raf)
  }, [fase, item])

  // visível → saindo depois do tempo de leitura (pausa enquanto o dedo/mouse está em cima)
  useEffect(() => {
    if (fase !== 'visivel' || !item || pausado) return
    const id = setTimeout(() => setFase('saindo'), tempoLeitura(item.inc.texto))
    return () => clearTimeout(id)
  }, [fase, item, pausado])

  // saindo → remove depois do fade
  useEffect(() => {
    if (fase !== 'saindo') return
    const id = setTimeout(() => setItem(null), SAIDA_MS)
    return () => clearTimeout(id)
  }, [fase])

  const estilo = item ? ESTILO[item.inc.tom] : null
  const Icon = estilo?.icon

  return (
    <IncentivoCtx.Provider value={{ mostrar }}>
      {children}
      <div aria-live="polite" role="status"
        className={cn(
          'pointer-events-none fixed inset-x-3 z-[44] flex justify-center transition-[bottom] duration-300 lg:inset-x-auto lg:right-6 lg:w-[380px]',
          // fica acima da barra de descanso quando ela está aberta
          descanso.ativo
            ? 'bottom-[calc(env(safe-area-inset-bottom)+180px)] lg:bottom-[112px]'
            : 'bottom-[calc(env(safe-area-inset-bottom)+92px)] lg:bottom-6',
        )}>
        {item && estilo && (
          <div key={item.id}
            onPointerEnter={() => setPausado(true)} onPointerLeave={() => setPausado(false)}
            className={cn(
              'pointer-events-auto w-full max-w-2xl rounded-2xl border border-border bg-card shadow-[0_8px_30px_rgba(44,35,37,0.16)]',
              'flex items-start gap-3 p-3 pr-1.5 motion-reduce:transition-none',
              fase === 'saindo'
                ? 'opacity-0 translate-y-1 transition-[opacity,transform] ease-out'
                : 'transition-[opacity,transform] duration-300 ease-out',
              fase === 'entrando' ? 'opacity-0 translate-y-3' : fase === 'visivel' && 'opacity-100 translate-y-0',
            )}
            style={fase === 'saindo' ? { transitionDuration: `${SAIDA_MS}ms` } : undefined}>
            <span className={cn('h-9 w-9 rounded-full flex items-center justify-center flex-shrink-0', estilo.fundo)}>
              <Icon className={cn('h-[18px] w-[18px]', estilo.cor)} strokeWidth={2} aria-hidden />
            </span>
            <p className="flex-1 min-w-0 pt-1.5 text-sm font-medium leading-snug text-foreground">{item.inc.texto}</p>
            <button onClick={() => setFase('saindo')} aria-label="Fechar mensagem"
              className="press h-9 w-9 rounded-full flex items-center justify-center text-muted-foreground hover:bg-muted flex-shrink-0">
              <X className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>
    </IncentivoCtx.Provider>
  )
}

/**
 * Oferece o incentivo ao card flutuante quando `ativo` e a mensagem muda.
 * Quem decide se aparece é a regra de frequência (deveMostrar): é esporádico.
 * Enquanto o aluno digita, espera ele parar (~0,7 s) para não piscar a cada tecla.
 * Não renderiza nada no lugar.
 */
export function IncentivoFlutuante({ incentivo, ativo, exercicio }: { incentivo: Incentivo | null; ativo: boolean; exercicio: string }) {
  const ctx = useContext(IncentivoCtx)
  const ultimo = useRef<string | null>(null)
  const texto = incentivo?.texto ?? null

  useEffect(() => {
    if (!ctx || !ativo || !incentivo || !texto || texto === ultimo.current) return
    const espera = ultimo.current == null ? 200 : 700
    const id = setTimeout(() => { ultimo.current = texto; ctx.mostrar(incentivo, exercicio) }, espera)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx, ativo, texto])

  // Fechou o exercício: na próxima abertura mostra de novo
  useEffect(() => { if (!ativo) ultimo.current = null }, [ativo])

  return null
}
