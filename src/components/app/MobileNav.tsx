'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Home, ClipboardList, UserCircle, Dumbbell, Utensils, HeartPulse, Droplet, Apple, ChevronRight } from 'lucide-react'
import { IconChip, CORES } from '@/components/app/AppShell'
import { cn } from '@/lib/utils'

export interface PrescricoesResumo {
  treinos: number
  refeicoes: number
  cardios: number
}

const PRESC_ROUTES = ['/dashboard/treinos', '/dashboard/dieta', '/dashboard/cardio', '/dashboard/alimentacao', '/dashboard/agua']
const plural = (n: number, s: string, p: string) => `${n} ${n === 1 ? s : p}`

export function MobileNav({ resumo }: { resumo: PrescricoesResumo }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)

  useEffect(() => { setOpen(false) }, [pathname])

  // As opções do menu Prescrições são botões (não <Link>), então o Next não as
  // pré-carrega sozinho: pré-carregamos aqui para a troca de tela ser imediata.
  useEffect(() => {
    ['/dashboard', ...PRESC_ROUTES, '/dashboard/perfil'].forEach(r => router.prefetch(r))
  }, [router])

  const isHome = pathname === '/dashboard'
  const isPresc = PRESC_ROUTES.some(r => pathname.startsWith(r))
  const isPerfil = pathname.startsWith('/dashboard/perfil')

  const opcoes = [
    { href: '/dashboard/treinos', label: 'Treinos', desc: 'Seus treinos da semana', icon: Dumbbell, cor: 'var(--rose-text)', tint: CORES.treinoTint,
      info: `${plural(resumo.treinos, 'treino', 'treinos')} no plano` },
    { href: '/dashboard/dieta', label: 'Dieta', desc: 'Refeições e metas do dia', icon: Utensils, cor: CORES.dieta, tint: CORES.dietaTint,
      info: `${plural(resumo.refeicoes, 'refeição', 'refeições')} por dia` },
    { href: '/dashboard/cardio', label: 'Cardio', desc: 'Prescrito e registrado', icon: HeartPulse, cor: CORES.cardio, tint: CORES.cardioTint,
      info: `${plural(resumo.cardios, 'cardio prescrito', 'cardios prescritos')}` },
    { href: '/dashboard/alimentacao', label: 'Alimentação', desc: 'O que você comeu hoje', icon: Apple, cor: CORES.dieta, tint: CORES.dietaTint,
      info: 'Calorias e macros do dia' },
    { href: '/dashboard/agua', label: 'Água', desc: 'Quanto você bebeu hoje', icon: Droplet, cor: CORES.agua, tint: CORES.aguaTint,
      info: 'Registre a cada copo' },
  ]

  return (
    <>
      <div
        className={cn('fixed inset-0 z-40 bg-[#2c2325]/45 transition-opacity duration-200 lg:hidden', open ? 'opacity-100' : 'opacity-0 pointer-events-none')}
        onClick={() => setOpen(false)}
        aria-hidden="true"
      />
      <section
        className={cn(
          'fixed inset-x-0 bottom-0 z-50 bg-card rounded-t-3xl px-6 pt-3 pb-[calc(env(safe-area-inset-bottom)+100px)] transition-transform duration-200 ease-out lg:hidden',
          open ? 'translate-y-0' : 'translate-y-full'
        )}
        role="dialog"
        aria-label="Prescrições"
        aria-hidden={!open}
      >
        <div className="mx-auto mb-5 h-1 w-10 rounded-full bg-foreground/20" />
        <h2 className="text-[28px] font-normal tracking-[-0.03em] text-foreground">Prescrições</h2>
        <p className="text-muted-foreground mt-1 mb-3">O que o seu profissional montou para você.</p>
        {opcoes.map((o, i) => (
          <button
            key={o.href}
            onClick={() => router.push(o.href)}
            tabIndex={open ? 0 : -1}
            className={cn('w-full flex items-center gap-4 py-4 text-left min-h-[72px]', i > 0 && 'border-t border-border')}
          >
            <IconChip icon={o.icon} color={o.cor} tint={o.tint} size={52} />
            <span className="flex-1 min-w-0">
              <span className="block text-lg font-medium text-foreground">{o.label}</span>
              <span className="block text-foreground">{o.desc}</span>
              <span className="block text-xs font-medium text-muted-foreground">{o.info}</span>
            </span>
            <ChevronRight className="h-5 w-5 text-muted-foreground" strokeWidth={1.75} />
          </button>
        ))}
      </section>

      <nav
        aria-label="Navegação principal"
        className="fixed inset-x-0 bottom-0 z-[55] px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pointer-events-none lg:hidden"
      >
        <div className="pointer-events-auto mx-auto flex h-16 max-w-[340px] items-center justify-between gap-1 rounded-full bg-[#2c2325] p-2 shadow-[0_10px_30px_-12px_rgba(44,35,37,0.55)] ring-1 ring-white/5 dark:bg-[#3a3032] dark:ring-white/10">
          <NavItem href="/dashboard" label="Início" icon={Home} active={isHome && !open} />
          <button
            onClick={() => setOpen(v => !v)}
            aria-expanded={open}
            aria-label="Prescrições"
            className={itemClass(isPresc || open)}
          >
            <ClipboardList className="h-[22px] w-[22px] shrink-0" strokeWidth={1.75} />
            <Label active={isPresc || open}>Prescrições</Label>
          </button>
          <NavItem href="/dashboard/perfil" label="Perfil" icon={UserCircle} active={isPerfil && !open} />
        </div>
      </nav>
    </>
  )
}

// Item da barra: inativo é só o ícone; o ativo vira uma pílula rosa que se
// expande e mostra o nome. A largura anima junto com o rótulo.
function itemClass(active: boolean) {
  return cn(
    'relative flex h-12 min-w-[48px] items-center justify-center rounded-full px-3.5',
    'motion-safe:transition-[background-color,color,flex-grow] motion-safe:duration-200 ease-out',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d45f88] focus-visible:ring-offset-2 focus-visible:ring-offset-[#2c2325]',
    'active:scale-[0.96]',
    active
      ? 'flex-[1.6] bg-[#e8799f] text-[#2c2325]'
      : 'flex-1 text-[#f8f3f2]/60 hover:text-[#f8f3f2] hover:bg-white/5'
  )
}

function Label({ active, children }: { active: boolean; children: React.ReactNode }) {
  return (
    <span
      className={cn(
        'overflow-hidden whitespace-nowrap text-[13px] font-medium',
        'motion-safe:transition-[max-width,opacity,margin] motion-safe:duration-200 ease-out',
        active ? 'ml-2 max-w-[110px] opacity-100' : 'ml-0 max-w-0 opacity-0'
      )}
    >
      {children}
    </span>
  )
}

function NavItem({ href, label, icon: Icon, active }: { href: string; label: string; icon: any; active: boolean }) {
  return (
    <Link href={href} aria-current={active ? 'page' : undefined} aria-label={label} className={itemClass(active)}>
      <Icon className="h-[22px] w-[22px] shrink-0" strokeWidth={1.75} />
      <Label active={active}>{label}</Label>
    </Link>
  )
}
