'use client'

import { useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Flame, Dumbbell, Utensils, HeartPulse, ArrowRight, Play, Check, Scale, Droplets, Apple, Info, RotateCw, Loader2, Moon } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { Sheet } from '@/components/app/Sheet'
import { AppScreen, SectionTitle, ProgressBar, IconChip, CORES } from '@/components/app/AppShell'
import { dateKey, weekDays, DIAS_CURTOS, currentStreak, bestStreak, letraTreino, parseKey, MAX_DESCANSOS_SEGUIDOS } from '@/lib/dates'
import { somaMacros, round, ordenarRefeicoes } from '@/lib/dieta'
import type { DietaPlano, DietaRefeicao, CardioPrescricao } from '@/types'
import { cn } from '@/lib/utils'
import { ConviteAvisos } from '@/components/home/ConviteAvisos'
import { metaAgua, fmtL } from '@/lib/agua'
import { metaKcal, fmtKcal } from '@/lib/alimentacao'

type Tab = 'treino' | 'dieta' | 'cardio'

interface Props {
  userId: string
  nome: string
  /** Dias ('yyyy-MM-dd') marcados como descanso */
  descansos?: string[]
  /** Água registrada (ontem e hoje, filtrado pelo dia local aqui) e meta própria. null = tabela indisponível */
  agua?: { registros: { ml: number; data: string }[]; metaPropriaMl: number | null } | null
  /** Calorias registradas (ontem e hoje) e meta própria. null = tabela indisponível */
  alimentacao?: { registros: { kcal: number; data: string }[]; metaPropriaKcal: number | null } | null
  treinos: { id: string; titulo: string; lista_exercicios: any[] }[]
  progressoes: { treino_id: string; data_registro: string }[]
  plano: DietaPlano | null
  refeicoes: DietaRefeicao[]
  checks: { refeicao_id: string; data: string }[]
  cardioPrescricoes: CardioPrescricao[]
  cardioRegistros: { id: string; data: string; tipo: string; duracao_min: number | null }[]
  avaliacoes: { peso: number | null; percentual_gordura: number | null; created_at: string }[]
  falhas?: ('treino' | 'dieta' | 'cardio' | 'progresso')[]
}

/** Próximo treino da rotação A → B → C, considerando o que foi feito antes de `key`. */
function proximoTreino(treinos: Props['treinos'], progressoes: Props['progressoes'], key: string) {
  const anteriores = progressoes.filter(x => x.data_registro < key).sort((a, b) => b.data_registro.localeCompare(a.data_registro))
  const ultimoIdx = anteriores.length ? treinos.findIndex(t => t.id === anteriores[0].treino_id) : -1
  const idx = (ultimoIdx + 1) % treinos.length
  return { idx, treino: treinos[idx] }
}

const n = (v: number) => round(v).toLocaleString('pt-BR')
const dias = (v: number) => `${v} dia${v !== 1 ? 's' : ''}`

export function HomeView(p: Props) {
  const today = new Date()
  const todayKey = dateKey(today)
  const [selected, setSelected] = useState(todayKey)
  const [tab, setTab] = useState<Tab>(p.treinos.length ? 'treino' : p.plano ? 'dieta' : 'cardio')

  const refeicoes = useMemo(() => ordenarRefeicoes(p.refeicoes), [p.refeicoes])
  const falhas = new Set(p.falhas ?? [])
  const router = useRouter()
  const [recarregando, startRecarregar] = useTransition()
  const [regrasOpen, setRegrasOpen] = useState(false)

  // Dias de descanso: pausam a sequência em vez de zerar
  const [descansos, setDescansos] = useState(() => new Set(p.descansos ?? []))
  const [salvandoDescanso, setSalvandoDescanso] = useState(false)
  const [erroDescanso, setErroDescanso] = useState<string | null>(null)

  async function alternarDescanso(k: string) {
    const marcar = !descansos.has(k)
    setSalvandoDescanso(true)
    setErroDescanso(null)
    const tabela = createClient().from('dias_descanso')
    const { error } = marcar
      ? await tabela.upsert({ user_id: p.userId, data: k }, { onConflict: 'user_id,data', ignoreDuplicates: true })
      : await tabela.delete().eq('user_id', p.userId).eq('data', k)
    setSalvandoDescanso(false)
    if (error) {
      console.error('Erro ao salvar descanso:', error)
      setErroDescanso(error.message.includes('dias_descanso')
        ? 'O dia de descanso ainda não está disponível. Avise seu profissional.'
        : 'Não foi possível salvar. Confira a conexão e tente de novo.')
      return
    }
    setDescansos(s => { const n = new Set(s); marcar ? n.add(k) : n.delete(k); return n })
  }

  const dados = useMemo(() => {
    const treinoDays = new Set(p.progressoes.map(x => x.data_registro))
    const cardioDays = new Set(p.cardioRegistros.map(x => x.data))
    const idsRef = new Set(refeicoes.map(r => r.id))
    const checksPorDia = new Map<string, Set<string>>()
    for (const c of p.checks) {
      if (!idsRef.has(c.refeicao_id)) continue
      if (!checksPorDia.has(c.data)) checksPorDia.set(c.data, new Set())
      checksPorDia.get(c.data)!.add(c.refeicao_id)
    }
    const dietaDays = new Set<string>()
    if (refeicoes.length) checksPorDia.forEach((s, d) => { if (s.size >= refeicoes.length) dietaDays.add(d) })
    const anyDays = new Set([...Array.from(treinoDays), ...Array.from(cardioDays), ...Array.from(dietaDays)])
    return { treinoDays, cardioDays, dietaDays, anyDays, checksPorDia }
  }, [p.progressoes, p.cardioRegistros, p.checks, refeicoes])

  // Descanso pausa as sequências geral, de treino e de cardio. A dieta segue valendo no descanso.
  const ehDescanso = (k: string) => descansos.has(k)
  const streak = currentStreak(k => dados.anyDays.has(k), today, ehDescanso)
  const recorde = Math.max(bestStreak(dados.anyDays, descansos), streak)
  const sTreino = currentStreak(k => dados.treinoDays.has(k), today, ehDescanso)
  const sDieta = currentStreak(k => dados.dietaDays.has(k), today)
  const sCardio = currentStreak(k => dados.cardioDays.has(k), today, ehDescanso)

  // O aluno pode trocar o treino de hoje (ex.: era o A, mas vai fazer o B)
  const [escolhidoId, setEscolhidoId] = useState<string | null>(null)
  const treinoHojePendente = p.treinos.length > 0 && !dados.treinoDays.has(todayKey) && !descansos.has(todayKey)
  const sugeridoHoje = treinoHojePendente ? proximoTreino(p.treinos, p.progressoes, todayKey) : null
  const idxEscolhido = escolhidoId ? p.treinos.findIndex(t => t.id === escolhidoId) : -1
  const proxHoje = sugeridoHoje && idxEscolhido >= 0
    ? { idx: idxEscolhido, treino: p.treinos[idxEscolhido] }
    : sugeridoHoje
  const mostrarBarra = !!proxHoje && selected === todayKey

  const semana = weekDays(today)
  const categorias = [
    p.treinos.length > 0 && { label: 'Treino', cor: CORES.treino, feito: (k: string) => dados.treinoDays.has(k),
      descanso: (k: string) => descansos.has(k) && !dados.treinoDays.has(k) },
    refeicoes.length > 0 && { label: 'Dieta', cor: CORES.dieta, feito: (k: string) => dados.dietaDays.has(k) },
    p.cardioPrescricoes.length > 0 && { label: 'Cardio', cor: CORES.cardio, feito: (k: string) => dados.cardioDays.has(k) },
  ].filter(Boolean) as { label: string; cor: string; feito: (k: string) => boolean; descanso?: (k: string) => boolean }[]
  const statusDia = (k: string) => categorias.length
    ? ': ' + categorias.map(c => `${c.label.toLowerCase()} ${c.feito(k) ? 'feito' : c.descanso?.(k) ? 'descanso' : 'pendente'}`).join(', ')
    : ''
  const selLabel = selected === todayKey ? 'Hoje' : format(parseKey(selected), "EEE, dd", { locale: ptBR })

  return (
    <AppScreen>
      <header className="flex items-center gap-3 pt-2">
        <span className="h-12 w-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-xl font-medium">
          {p.nome[0]?.toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="enter text-[28px] leading-tight font-normal tracking-[-0.03em] text-foreground truncate">Olá, {p.nome}</h1>
          <p className="enter-2 text-sm text-muted-foreground capitalize">{format(today, "EEEE, d 'de' MMMM", { locale: ptBR })}</p>
        </div>
      </header>

      {falhas.size > 0 && (
        <div role="alert" className="app-card mt-5 p-4 flex items-start gap-3 border-destructive/40">
          <div className="flex-1">
            <p className="font-medium text-foreground">Não conseguimos carregar tudo</p>
            <p className="text-sm text-muted-foreground mt-0.5">
              {Array.from(falhas).map(f => ({ treino: 'treinos', dieta: 'dieta', cardio: 'cardio', progresso: 'avaliações' }[f])).join(', ')} ficaram de fora.
              Confira a conexão e tente de novo.
            </p>
          </div>
          <button onClick={() => startRecarregar(() => router.refresh())} disabled={recarregando} className="btn-secondary flex-shrink-0">
            {recarregando ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCw className="h-4 w-4" strokeWidth={1.75} />} Tentar de novo
          </button>
        </div>
      )}

      <ConviteAvisos />

      {/* Sequência: toque para ver como cada uma é contada */}
      <button onClick={() => setRegrasOpen(true)} aria-haspopup="dialog" className="lift app-card w-full text-left p-4 mt-5 flex items-center gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-0">
          <IconChip icon={Flame} color="var(--rose-text)" tint={CORES.treinoTint} size={48} />
          <div className="min-w-0">
            <p className="text-[28px] leading-[1.1] tracking-[-0.03em] text-foreground">{dias(streak)} <span className="text-base text-muted-foreground tracking-normal">seguidos</span></p>
            <p className="text-xs font-medium text-muted-foreground flex items-center gap-1">Com alguma atividade · recorde {recorde} <Info className="h-3.5 w-3.5" strokeWidth={1.75} /></p>
          </div>
        </div>
        <div className="w-px self-stretch bg-border" />
        <div className="w-[118px] space-y-0.5">
          <StreakRow icon={Utensils} label="Dieta" v={sDieta} />
          <StreakRow icon={Dumbbell} label="Treino" v={sTreino} />
          <StreakRow icon={HeartPulse} label="Cardio" v={sCardio} />
        </div>
      </button>

      <Sheet open={regrasOpen} onClose={() => setRegrasOpen(false)} title="Como as sequências contam">
        <dl className="space-y-4">
          <Regra t="Sequência geral" d="Dias seguidos em que você fez pelo menos uma coisa: registrou carga no treino, marcou todas as refeições ou registrou um cardio." />
          <Regra t="Treino" d="Dias seguidos com pelo menos uma carga registrada." />
          <Regra t="Dieta" d="Dias seguidos com todas as refeições do plano marcadas como feitas." />
          <Regra t="Cardio" d="Dias seguidos com pelo menos um cardio registrado." />
          <Regra t="Recorde" d="A maior sequência geral dos últimos 120 dias." />
          <Regra t="Dia de descanso" d={`Marque o dia como descanso no resumo de treino. A sequência fica pausada: o descanso não soma, mas também não zera. Vale para a sequência geral, de treino e de cardio, até ${MAX_DESCANSOS_SEGUIDOS} descansos seguidos.`} />
        </dl>
        <p className="text-sm text-muted-foreground mt-5">Se hoje ainda não teve atividade, a sequência conta até ontem. Ela só zera quando um dia inteiro passa em branco sem ser descanso.</p>
      </Sheet>

      {/* Semana */}
      <div className="flex justify-between mt-4">
        {semana.map((d, i) => {
          const k = dateKey(d)
          const ativo = k === selected
          return (
            <button key={k} onClick={() => setSelected(k)} aria-pressed={ativo}
              aria-label={`${format(d, "EEEE, d 'de' MMMM", { locale: ptBR })}${statusDia(k)}`}
              className={cn('press w-[42px] h-[72px] rounded-2xl border flex flex-col items-center justify-center gap-0.5 transition-colors duration-150',
                ativo ? 'bg-[#2c2325] border-[#2c2325] text-[#f8f3f2] dark:bg-[#f8f3f2] dark:border-[#f8f3f2] dark:text-[#2c2325]' : 'bg-card border-border text-foreground',
                k === todayKey && !ativo && 'border-primary')}>
              <span className={cn('text-xs font-medium', ativo ? 'opacity-70' : 'text-muted-foreground')}>{DIAS_CURTOS[i]}</span>
              <span className="text-lg leading-tight">{format(d, 'd')}</span>
              <span className="flex gap-[3px] mt-1 h-[7px]" aria-hidden="true">
                {categorias.map(c => <Dot key={c.label} color={c.cor} on={c.feito(k)} rest={!c.feito(k) && !!c.descanso?.(k)} />)}
              </span>
            </button>
          )
        })}
      </div>

      {categorias.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-muted-foreground" aria-hidden="true">
          {categorias.map(c => (
            <span key={c.label} className="flex items-center gap-1.5"><Dot color={c.cor} on />{c.label}</span>
          ))}
          <span className="flex items-center gap-1.5"><Dot color="hsl(var(--muted-foreground))" on={false} />pendente</span>
          {p.treinos.length > 0 && <span className="flex items-center gap-1.5"><Dot color={CORES.treino} on={false} rest />descanso</span>}
        </p>
      )}

      {/* Resumo do dia — o único painel escuro da tela */}
      <section aria-label={`Resumo de ${selLabel}`} className="app-panel mt-4 p-5">
        <p className="text-xs font-medium opacity-70">{selLabel} · {TABS[tab].titulo.toLowerCase()}</p>
        <div className="mt-2">
          {falhas.has(TAB_FALHA[tab]) ? <Vazio texto={`Não foi possível carregar ${TAB_FALHA_TXT[tab]}. Toque em "Tentar de novo" acima.`} /> : <>
          {tab === 'treino' && <TreinoResumo {...p} selected={selected} todayKey={todayKey} treinoDays={dados.treinoDays}
            escolhidoId={escolhidoId} onEscolher={setEscolhidoId}
            descanso={descansos.has(selected)} onDescanso={() => alternarDescanso(selected)}
            salvandoDescanso={salvandoDescanso} erroDescanso={erroDescanso} />}
          {tab === 'dieta' && <DietaResumo plano={p.plano} refeicoes={refeicoes} checados={dados.checksPorDia.get(selected)} />}
          {tab === 'cardio' && <CardioResumo prescricoes={p.cardioPrescricoes} registros={p.cardioRegistros} selected={selected} />}
          </>}
        </div>
        <div className="mt-4 flex items-center justify-between">
          <Link href={TABS[tab].href} className="flex items-center gap-1.5 font-medium min-h-[44px] hover:underline underline-offset-4">
            {TABS[tab].link} <ArrowRight className="h-[18px] w-[18px]" strokeWidth={1.75} />
          </Link>
          <div role="group" aria-label="Escolher resumo" className="flex gap-1 p-1 rounded-full bg-[#3a3032] dark:bg-[#e9e1e0]">
            {(Object.keys(TABS) as Tab[]).map(t => {
              const I = TABS[t].icon
              const on = t === tab
              return (
                <button key={t} onClick={() => setTab(t)} aria-label={TABS[t].titulo} aria-pressed={on}
                  className={cn('h-11 w-11 rounded-full flex items-center justify-center transition-colors duration-150',
                    on ? 'bg-[#f8f3f2] text-[#2c2325] dark:bg-[#2c2325] dark:text-[#f8f3f2]' : 'opacity-60 hover:opacity-100')}>
                  <I className="h-5 w-5" strokeWidth={1.75} />
                </button>
              )
            })}
          </div>
        </div>
      </section>

      {/* Progresso */}
      <SectionTitle right={<Link href="/dashboard/progresso" className="link-rose min-h-[44px] flex items-center">Ver fotos</Link>}>Progresso</SectionTitle>
      {falhas.has('progresso')
        ? <div className="app-card p-4 text-muted-foreground">Não foi possível carregar sua avaliação física.</div>
        : <ProgressoCard avaliacoes={p.avaliacoes} />}
      <AlimentacaoCard alimentacao={p.alimentacao} planoKcal={p.plano?.meta_kcal ?? null} todayKey={todayKey} />
      <AguaCard agua={p.agua} aguaLitrosPlano={p.plano?.agua_litros ?? null} todayKey={todayKey} />
      {mostrarBarra && proxHoje && (
        <>
          <div className="h-16 lg:hidden" aria-hidden="true" />
          <div className="fixed inset-x-0 z-30 px-6 lg:hidden bottom-[calc(env(safe-area-inset-bottom)+92px)]">
            <Link href={`/dashboard/treinos?t=${proxHoje.treino.id}&iniciar=1`} className="btn-primary w-full h-14 max-w-2xl mx-auto flex">
              <Play className="h-4 w-4 fill-current" /> Iniciar treino {letraTreino(proxHoje.idx)} · {proxHoje.treino.titulo}
            </Link>
          </div>
        </>
      )}
    </AppScreen>
  )
}

/** Calorias de hoje: atalho para o registro de alimentação */
function AlimentacaoCard({ alimentacao, planoKcal, todayKey }: { alimentacao: Props['alimentacao']; planoKcal: number | null; todayKey: string }) {
  if (!alimentacao) return null
  const meta = metaKcal(planoKcal, alimentacao.metaPropriaKcal)
  const hoje = alimentacao.registros.filter(r => r.data === todayKey).reduce((s, r) => s + r.kcal, 0)
  return (
    <Link href="/dashboard/alimentacao" className="lift app-card mt-3 p-4 flex items-center gap-4">
      <IconChip icon={Apple} color={CORES.dieta} tint={CORES.dietaTint} size={48} />
      <div className="flex-1 min-w-0">
        <p className="text-[28px] leading-[1.1] tracking-[-0.03em] text-foreground tabular-nums">
          {fmtKcal(hoje)} <span className="text-base text-muted-foreground tracking-normal">de {fmtKcal(meta.kcal)} kcal</span>
        </p>
        <p className="text-xs font-medium text-muted-foreground">{hoje >= meta.kcal ? 'Meta de calorias atingida' : 'Alimentação hoje · toque para registrar'}</p>
        <ProgressBar value={meta.kcal ? (hoje / meta.kcal) * 100 : 0} color={CORES.dieta} className="mt-2" />
      </div>
      <ArrowRight className="h-5 w-5 text-muted-foreground flex-shrink-0" strokeWidth={1.75} />
    </Link>
  )
}

/** Água de hoje: atalho para a tela de registro */
function AguaCard({ agua, aguaLitrosPlano, todayKey }: { agua: Props['agua']; aguaLitrosPlano: number | null; todayKey: string }) {
  const meta = metaAgua(aguaLitrosPlano, agua?.metaPropriaMl)
  // Sem a tabela de água: mantém o card antigo, só com a meta do profissional
  if (!agua) {
    if (meta.origem !== 'profissional') return null
    return (
      <div className="app-card mt-3 p-4 flex items-center gap-4">
        <IconChip icon={Droplets} color={CORES.agua} tint={CORES.aguaTint} size={48} />
        <div>
          <p className="text-[28px] leading-[1.1] tracking-[-0.03em] text-foreground">{fmtL(meta.ml)} L</p>
          <p className="text-xs font-medium text-muted-foreground">Meta de água por dia</p>
        </div>
      </div>
    )
  }
  const hoje = agua.registros.filter(r => r.data === todayKey).reduce((s, r) => s + r.ml, 0)
  return (
    <Link href="/dashboard/agua" className="lift app-card mt-3 p-4 flex items-center gap-4">
      <IconChip icon={Droplets} color={CORES.agua} tint={CORES.aguaTint} size={48} />
      <div className="flex-1 min-w-0">
        <p className="text-[28px] leading-[1.1] tracking-[-0.03em] text-foreground">
          {fmtL(hoje)} <span className="text-base text-muted-foreground tracking-normal">de {fmtL(meta.ml)} L</span>
        </p>
        <p className="text-xs font-medium text-muted-foreground">{hoje >= meta.ml ? 'Meta de água atingida' : 'Água hoje · toque para registrar'}</p>
        <ProgressBar value={meta.ml ? (hoje / meta.ml) * 100 : 0} color={CORES.agua} className="mt-2" />
      </div>
      <ArrowRight className="h-5 w-5 text-muted-foreground flex-shrink-0" strokeWidth={1.75} />
    </Link>
  )
}

function Regra({ t, d }: { t: string; d: string }) {
  return (
    <div>
      <dt className="font-medium text-foreground">{t}</dt>
      <dd className="text-muted-foreground">{d}</dd>
    </div>
  )
}

function StreakRow({ icon: Icon, label, v }: { icon: any; label: string; v: number }) {
  return (
    <div className="flex items-center gap-2 text-sm h-6">
      <Icon className="h-4 w-4 text-muted-foreground" strokeWidth={1.75} />
      <span className="flex-1 text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{v > 0 ? dias(v) : '—'}</span>
    </div>
  )
}

/** Feito = ponto cheio; pendente = só o contorno; descanso = traço. A forma muda, não só a cor. */
function Dot({ color, on, rest }: { color: string; on: boolean; rest?: boolean }) {
  if (rest) return <span className="h-[3px] w-[7px] rounded-full flex-shrink-0 self-center" style={{ background: color, opacity: 0.7 }} />
  return (
    <span className="h-[7px] w-[7px] rounded-full flex-shrink-0"
      style={on ? { background: color } : { boxShadow: `inset 0 0 0 1.5px ${color}`, opacity: 0.55 }} />
  )
}

const TABS: Record<Tab, { titulo: string; icon: any; href: string; link: string }> = {
  treino: { titulo: 'Treino', icon: Dumbbell, href: '/dashboard/treinos', link: 'Ver treinos' },
  dieta: { titulo: 'Dieta', icon: Utensils, href: '/dashboard/dieta', link: 'Ver dieta' },
  cardio: { titulo: 'Cardio', icon: HeartPulse, href: '/dashboard/cardio', link: 'Ver cardio' },
}

const TAB_FALHA = { treino: 'treino', dieta: 'dieta', cardio: 'cardio' } as const
const TAB_FALHA_TXT = { treino: 'seus treinos', dieta: 'sua dieta', cardio: 'seu cardio' } as const

const PANEL_TRACK = 'rgba(128,118,120,0.35)'

function Big({ v, unit, of }: { v: string; unit: string; of?: string }) {
  return (
    <p className="flex items-baseline gap-2 flex-wrap">
      <span className="text-[44px] leading-none tracking-[-0.04em]">{v}</span>
      <span className="text-lg opacity-70">{of ? `${unit} ${of}` : unit}</span>
    </p>
  )
}

function Vazio({ texto }: { texto: string }) {
  return <p className="py-4 opacity-80">{texto}</p>
}

function TreinoResumo({ treinos, progressoes, selected, todayKey, treinoDays, escolhidoId, onEscolher,
  descanso, onDescanso, salvandoDescanso, erroDescanso }: Props & {
  selected: string; todayKey: string; treinoDays: Set<string>
  escolhidoId: string | null; onEscolher: (id: string | null) => void
  descanso: boolean; onDescanso: () => void; salvandoDescanso: boolean; erroDescanso: string | null
}) {
  if (!treinos.length) return <Vazio texto="Seu profissional ainda não montou seus treinos. Eles aparecem aqui assim que forem prescritos." />

  const feitos = Array.from(new Set(progressoes.filter(x => x.data_registro === selected).map(x => x.treino_id)))
    .map(id => treinos.find(t => t.id === id)).filter(Boolean) as Props['treinos']
  const naSemana = weekDays(parseKey(selected)).map(dateKey).filter(k => treinoDays.has(k)).length
  const rodape = <p className="text-sm opacity-70 mt-3">{naSemana} treino{naSemana !== 1 ? 's' : ''} nesta semana</p>

  // Marcar/desmarcar descanso: só hoje e dias passados da semana exibida
  const podeDescanso = selected <= todayKey
  const botaoDescanso = podeDescanso && (
    <>
      <button type="button" onClick={onDescanso} disabled={salvandoDescanso} aria-pressed={descanso}
        className="press mt-4 h-11 px-4 rounded-full border border-current text-sm font-medium inline-flex items-center gap-2 opacity-80 hover:opacity-100 disabled:opacity-50">
        {salvandoDescanso ? <Loader2 className="h-4 w-4 animate-spin" /> : <Moon className="h-4 w-4" strokeWidth={1.75} />}
        {descanso ? 'Desfazer descanso' : selected === todayKey ? 'Hoje é dia de descanso' : 'Marcar como descanso'}
      </button>
      {erroDescanso && <p role="alert" className="text-sm mt-2 text-[#f2a7a1] dark:text-destructive">{erroDescanso}</p>}
    </>
  )

  // Dia com registro: mostra o que foi feito
  if (feitos.length) {
    return (
      <div>
        <p className="flex items-center gap-2 opacity-80"><Check className="h-5 w-5" strokeWidth={2} /> Treino feito</p>
        <p className="text-[32px] leading-tight tracking-[-0.03em] mt-1">{feitos.map(t => t.titulo).join(' + ')}</p>
        {rodape}
      </div>
    )
  }

  // Dia marcado como descanso (hoje ou passado)
  if (descanso && podeDescanso) {
    return (
      <div>
        <p className="flex items-center gap-2 opacity-80"><Moon className="h-5 w-5" strokeWidth={1.75} /> Dia de descanso</p>
        <p className="text-[28px] leading-tight tracking-[-0.03em] mt-1">Recuperação</p>
        <p className="opacity-70 mt-1">Sua sequência fica pausada hoje: não soma, mas também não zera.</p>
        <div>{botaoDescanso}</div>
        {rodape}
      </div>
    )
  }

  // Dia passado sem registro: não oferece "Iniciar" (a carga sairia com a data de hoje)
  if (selected < todayKey) {
    return (
      <div>
        <p className="text-[28px] leading-tight tracking-[-0.03em]">Sem treino registrado</p>
        <p className="opacity-70 mt-1">Nenhuma carga foi registrada neste dia. Se foi descanso, marque para não perder a sequência.</p>
        <div>{botaoDescanso}</div>
        {rodape}
      </div>
    )
  }

  const sugerido = proximoTreino(treinos, progressoes, selected)
  // Hoje vale a escolha do aluno; nos dias futuros, só a previsão da rotação
  const idxEscolhido = selected === todayKey && escolhidoId ? treinos.findIndex(t => t.id === escolhidoId) : -1
  const idx = idxEscolhido >= 0 ? idxEscolhido : sugerido.idx
  const treino = treinos[idx]
  const trocado = idx !== sugerido.idx
  const cabecalho = (rotulo: string) => (
    <div className="flex items-center gap-3">
      <span className="h-12 w-12 rounded-2xl bg-primary text-primary-foreground flex items-center justify-center text-xl">{letraTreino(idx)}</span>
      <div className="min-w-0">
        <p className="text-xs font-medium opacity-70">{rotulo} · {treino.lista_exercicios?.length ?? 0} exercícios</p>
        <p className="text-[28px] leading-tight tracking-[-0.03em] truncate">{treino.titulo}</p>
      </div>
    </div>
  )

  // Dia futuro: só a previsão, sem ação
  if (selected > todayKey) {
    return (
      <div>
        {cabecalho('Previsto')}
        <p className="text-sm opacity-70 mt-3">Segue a ordem dos seus treinos a partir do último registrado.</p>
      </div>
    )
  }

  // Hoje: a ação principal. No celular ela fica fixa perto da barra inferior.
  return (
    <div>
      {cabecalho(trocado ? `Escolhido para hoje · sugerido era o ${letraTreino(sugerido.idx)}` : 'Treino de hoje')}
      {treinos.length > 1 && (
        <div className="mt-4">
          <p className="text-xs font-medium opacity-70 mb-2">Trocar treino</p>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Escolher o treino de hoje">
            {treinos.map((t, i) => {
              const on = i === idx
              return (
                <button key={t.id} type="button" role="radio" aria-checked={on}
                  onClick={() => onEscolher(i === sugerido.idx ? null : t.id)}
                  title={t.titulo}
                  className={cn('press h-11 min-w-[44px] px-3 rounded-full border text-sm font-medium transition-colors max-w-[180px] truncate',
                    on ? 'bg-primary text-primary-foreground border-primary' : 'border-current opacity-60 hover:opacity-100')}>
                  {letraTreino(i)}<span className="font-normal opacity-80"> · {t.titulo}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      <Link href={`/dashboard/treinos?t=${treino.id}&iniciar=1`} className="btn-primary w-full mt-4 h-12 hidden lg:flex">
        <Play className="h-4 w-4 fill-current" /> Iniciar treino
      </Link>
      <div>{botaoDescanso}</div>
      {rodape}
    </div>
  )
}

function DietaResumo({ plano, refeicoes, checados }: { plano: DietaPlano | null; refeicoes: DietaRefeicao[]; checados?: Set<string> }) {
  if (!plano || !refeicoes.length) return <Vazio texto="Nenhuma refeição no seu plano ainda." />
  const total = somaMacros(refeicoes)
  const feitas = refeicoes.filter(r => checados?.has(r.id))
  const cons = somaMacros(feitas)
  const meta = {
    kcal: plano.meta_kcal || total.kcal, proteina: plano.meta_proteina || total.proteina,
    carbo: plano.meta_carbo || total.carbo, gordura: plano.meta_gordura || total.gordura,
  }
  const pct = meta.kcal ? (cons.kcal / meta.kcal) * 100 : 0
  const falta = meta.kcal - cons.kcal
  return (
    <div>
      <Big v={n(cons.kcal)} unit="de" of={`${n(meta.kcal)} kcal`} />
      <ProgressBar value={pct} color="#e8799f" track={PANEL_TRACK} className="mt-4" />
      <p className="text-sm mt-2 opacity-70">
        {feitas.length} de {refeicoes.length} refeições · {falta > 0 ? `faltam ${n(falta)} kcal` : 'meta atingida'}
      </p>
      <div className="grid grid-cols-3 gap-2 mt-4">
        <Macro label="Proteína" v={cons.proteina} m={meta.proteina} />
        <Macro label="Carbo" v={cons.carbo} m={meta.carbo} />
        <Macro label="Gordura" v={cons.gordura} m={meta.gordura} />
      </div>
    </div>
  )
}

function Macro({ label, v, m }: { label: string; v: number; m: number }) {
  return (
    <div className="rounded-2xl p-3 bg-[#3a3032] dark:bg-[#e9e1e0]">
      <p className="text-xs font-medium opacity-70">{label}</p>
      <p className="mt-0.5 mb-2">{n(v)} <span className="opacity-70">/ {n(m)} g</span></p>
      <ProgressBar value={m ? (v / m) * 100 : 0} color="currentColor" track={PANEL_TRACK} className="h-1" />
    </div>
  )
}

function CardioResumo({ prescricoes, registros, selected }: { prescricoes: CardioPrescricao[]; registros: Props['cardioRegistros']; selected: string }) {
  const semanaKeys = new Set(weekDays(parseKey(selected)).map(dateKey))
  const daSemana = registros.filter(r => semanaKeys.has(r.data))
  const minSemana = daSemana.reduce((s, r) => s + (r.duracao_min ?? 0), 0)
  const metaMin = prescricoes.reduce((s, c) => s + (c.duracao_min ?? 0) * (c.frequencia_semana ?? 1), 0)
  const metaSessoes = prescricoes.reduce((s, c) => s + (c.frequencia_semana ?? 0), 0)
  const doDia = registros.filter(r => r.data === selected)

  if (!prescricoes.length && !daSemana.length) return <Vazio texto="Nenhum cardio prescrito. Você ainda pode registrar os seus." />
  return (
    <div>
      <Big v={String(minSemana)} unit="min" of={metaMin ? `de ${metaMin} na semana` : 'na semana'} />
      {metaMin > 0 && <ProgressBar value={(minSemana / metaMin) * 100} color="#8fb2e3" track={PANEL_TRACK} className="mt-4" />}
      <p className="text-sm mt-2 opacity-70">{daSemana.length}{metaSessoes ? ` de ${metaSessoes}` : ''} sessões nesta semana</p>
      <div className="mt-4 space-y-2">
        {doDia.length ? doDia.map(r => (
          <div key={r.id} className="rounded-2xl px-3 py-2.5 flex items-center gap-2 bg-[#3a3032] dark:bg-[#e9e1e0]">
            <Check className="h-4 w-4" strokeWidth={2} /><span className="flex-1">{r.tipo}</span>
            <span className="opacity-70">{r.duracao_min ? `${r.duracao_min} min` : ''}</span>
          </div>
        )) : <p className="text-sm opacity-70">Nenhum cardio registrado neste dia.</p>}
      </div>
    </div>
  )
}

function ProgressoCard({ avaliacoes }: { avaliacoes: Props['avaliacoes'] }) {
  const [ult, ant] = avaliacoes
  if (!ult?.peso) {
    return (
      <div className="app-card p-4 flex items-center gap-4">
        <IconChip icon={Scale} color="hsl(var(--foreground))" tint="hsl(var(--muted))" size={48} />
        <p className="text-muted-foreground">Sua primeira avaliação física aparece aqui.</p>
      </div>
    )
  }
  const diff = ant?.peso ? Number(ult.peso) - Number(ant.peso) : null
  return (
    <div className="app-card p-4 flex items-center gap-4">
      <IconChip icon={Scale} color="hsl(var(--foreground))" tint="hsl(var(--muted))" size={48} />
      <div className="flex-1 min-w-0">
        <p className="text-[28px] leading-[1.1] tracking-[-0.03em] text-foreground">{String(ult.peso).replace('.', ',')} kg</p>
        <p className="text-xs font-medium text-muted-foreground">
          Avaliação de {format(new Date(ult.created_at), "d 'de' MMM", { locale: ptBR })}
          {diff !== null && diff !== 0 && ` · ${diff > 0 ? '+' : ''}${diff.toFixed(1).replace('.', ',')} kg`}
          {ult.percentual_gordura != null && ` · ${String(ult.percentual_gordura).replace('.', ',')}% de gordura`}
        </p>
      </div>
    </div>
  )
}
