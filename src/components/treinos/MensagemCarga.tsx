'use client'

import { Heart, Repeat, Sparkles, Sunrise, Target, TrendingUp, Trophy } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Incentivo, TomIncentivo } from '@/lib/incentivo'

const ESTILO: Record<TomIncentivo, { icon: any; cor: string }> = {
  lembrete: { icon: TrendingUp, cor: 'text-dieta' },
  subiu: { icon: TrendingUp, cor: 'text-dieta' },
  recorde: { icon: Trophy, cor: 'text-[var(--rose-text)]' },
  manteve: { icon: Repeat, cor: 'text-muted-foreground' },
  plato: { icon: Target, cor: 'text-amber-600 dark:text-amber-400' },
  desceu: { icon: Heart, cor: 'text-[var(--rose-text)]' },
  primeira: { icon: Sparkles, cor: 'text-[var(--rose-text)]' },
  retorno: { icon: Sunrise, cor: 'text-[var(--rose-text)]' },
}

/** Balão de incentivo que acompanha o campo de carga. */
export function MensagemCarga({ incentivo, className }: { incentivo: Incentivo | null; className?: string }) {
  if (!incentivo) return null
  const { icon: Icon, cor } = ESTILO[incentivo.tom]
  return (
    <div key={incentivo.tom} aria-live="polite"
      className={cn('flex items-start gap-2.5 rounded-xl bg-muted/50 px-3 py-2.5 animate-fade-in', className)}>
      <Icon className={cn('h-4 w-4 mt-0.5 flex-shrink-0', cor)} strokeWidth={2} aria-hidden />
      <p className="text-sm font-medium leading-snug text-foreground">{incentivo.texto}</p>
    </div>
  )
}
