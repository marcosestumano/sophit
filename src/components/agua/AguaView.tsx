'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { format, subDays } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { Droplet, GlassWater, CupSoda, Plus, Settings, Trash2, Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { AppScreen, ScreenHeader, SectionTitle, IconChip, CORES } from '@/components/app/AppShell'
import { Sheet, Field } from '@/components/app/Sheet'
import { dateKey, parseKey, DIAS_CURTOS } from '@/lib/dates'
import { metaAgua, sugestaoPorPeso, fmtMl, fmtL } from '@/lib/agua'
import { cn } from '@/lib/utils'

interface Registro { id: string; data: string; ml: number; recipiente: string | null; created_at: string }

interface Props {
  userId: string
  aguaLitrosPlano: number | null
  metaPropriaMl: number | null
  pesoKg: number | null
}

/** Garrafa no traço dos ícones Lucide (o Lucide não tem garrafa d'água) */
function Garrafa(props: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={props.strokeWidth ?? 1.75}
      strokeLinecap="round" strokeLinejoin="round" className={props.className} aria-hidden="true">
      <path d="M10 2h4" /><path d="M10.5 2v3L8 8.5V20a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V8.5L13.5 5V2" /><path d="M8 13h8" />
    </svg>
  )
}

const RECIPIENTES = [
  { ml: 200, nome: 'Copo', icon: GlassWater },
  { ml: 300, nome: 'Copo grande', icon: CupSoda },
  { ml: 500, nome: 'Garrafa', icon: Garrafa },
]
const iconeDo = (nome: string | null) => RECIPIENTES.find(r => r.nome === nome)?.icon ?? Droplet

function haQuanto(iso: string, agora: number) {
  const min = Math.floor((agora - new Date(iso).getTime()) / 60000)
  if (min < 1) return 'Agora'
  if (min < 60) return `Há ${min} min`
  if (min < 24 * 60) return `Há ${Math.floor(min / 60)}h`
  return format(new Date(iso), 'HH:mm')
}

export function AguaView({ userId, aguaLitrosPlano, metaPropriaMl, pesoKg }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const todayKey = dateKey()
  const dias = useMemo(() => Array.from({ length: 7 }, (_, i) => dateKey(subDays(parseKey(todayKey), 6 - i))), [todayKey])

  const [metaPropria, setMetaPropria] = useState(metaPropriaMl)
  const meta = metaAgua(aguaLitrosPlano, metaPropria)
  const [registros, setRegistros] = useState<Registro[]>([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState<number | null>(null)
  const [removendo, setRemovendo] = useState<string | null>(null)
  const [selected, setSelected] = useState(todayKey)
  const [sheetCustom, setSheetCustom] = useState(false)
  const [sheetMeta, setSheetMeta] = useState(false)
  const [agora, setAgora] = useState(() => Date.now())

  // Atualiza o "Há 5 min" sem recarregar a tela
  useEffect(() => { const t = setInterval(() => setAgora(Date.now()), 60_000); return () => clearInterval(t) }, [])

  const carregar = useCallback(async () => {
    setCarregando(true)
    const { data, error } = await supabase.from('agua_registros').select('*')
      .eq('user_id', userId).gte('data', dias[0]).lte('data', todayKey)
      .order('created_at', { ascending: false })
    if (error) {
      setErro(error.message.includes('agua_registros')
        ? 'O registro de água ainda não está ativo. Rode a migration 011_agua.sql no Supabase.'
        : 'Não foi possível carregar seus registros. Confira a conexão.')
    } else setErro(null)
    setRegistros((data ?? []) as Registro[])
    setCarregando(false)
  }, [supabase, userId, dias, todayKey])

  useEffect(() => { carregar() }, [carregar])

  const totalDia = (k: string) => registros.filter(r => r.data === k).reduce((s, r) => s + r.ml, 0)
  const totalHoje = totalDia(todayKey)
  const pct = meta.ml ? Math.round((totalHoje / meta.ml) * 100) : 0
  const falta = meta.ml - totalHoje
  const doDia = registros.filter(r => r.data === selected)

  async function adicionar(ml: number, recipiente: string) {
    if (!ml || ml <= 0) return
    setSalvando(ml)
    setErro(null)
    const { data, error } = await supabase.from('agua_registros')
      .insert({ user_id: userId, data: todayKey, ml, recipiente })
      .select('*').single()
    setSalvando(null)
    if (error || !data) {
      console.error('Erro ao registrar água:', error)
      setErro('Não foi possível registrar. Confira a conexão e tente de novo.')
      return
    }
    setRegistros(rs => [data as Registro, ...rs])
    setSelected(todayKey)
  }

  async function remover(id: string) {
    setRemovendo(id)
    const { data, error } = await supabase.from('agua_registros').delete()
      .eq('id', id).eq('user_id', userId).select('id')
    setRemovendo(null)
    if (error || !data?.length) {
      setErro('Não foi possível remover. Confira a conexão e tente de novo.')
      return
    }
    setRegistros(rs => rs.filter(r => r.id !== id))
  }

  const maxBarra = Math.max(meta.ml, ...dias.map(totalDia))
  const tituloLista = selected === todayKey ? 'Seu consumo hoje' : `Consumo de ${format(parseKey(selected), "EEEE, d", { locale: ptBR })}`

  return (
    <AppScreen>
      <ScreenHeader
        title="Água"
        sub={meta.origem === 'profissional' ? `Meta do seu profissional: ${fmtL(meta.ml)} L por dia` : `Meta de ${fmtL(meta.ml)} L por dia`}
        right={
          <button onClick={() => setSheetMeta(true)} aria-label="Ajustar meta de água"
            className="press h-11 w-11 rounded-full flex items-center justify-center hover:bg-muted -mr-2.5">
            <Settings className="h-[22px] w-[22px]" strokeWidth={1.75} />
          </button>
        }
      />

      {/* Resumo do dia — o painel escuro da tela */}
      <section aria-label="Água de hoje" className="app-panel mt-4 p-5 flex flex-col items-center">
        <Anel pct={pct} carregando={carregando}>
          <Droplet className="h-6 w-6 mb-1" style={{ color: CORES.agua }} strokeWidth={1.75} fill="currentColor" />
          <p className="flex items-baseline gap-1">
            <span className="text-[44px] leading-none tracking-[-0.04em] tabular-nums">{fmtMl(totalHoje)}</span>
            <span className="text-lg opacity-70">ml</span>
          </p>
          <p className="text-sm opacity-70 mt-1">de {fmtMl(meta.ml)} ml</p>
          <span className="mt-2 text-xs font-medium px-2.5 py-1 rounded-full bg-[#3a3032] dark:bg-[#e9e1e0]">{pct}% da meta</span>
        </Anel>
        <p className="mt-4 text-center" aria-live="polite">
          {falta > 0
            ? <>Faltam <span className="font-medium">{fmtMl(falta)} ml</span></>
            : <>Meta atingida{falta < 0 ? <span className="opacity-70"> · {fmtMl(-falta)} ml a mais</span> : null}</>}
        </p>
      </section>

      {erro && <p role="alert" className="form-error mt-3">{erro}</p>}

      {/* Registro rápido */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
        {RECIPIENTES.map(r => {
          const I = r.icon
          return (
            <button key={r.ml} type="button" onClick={() => adicionar(r.ml, r.nome)} disabled={salvando !== null}
              aria-label={`Adicionar ${r.nome.toLowerCase()} de ${r.ml} ml`}
              className="press app-card min-w-0 flex items-center gap-3 px-3 h-[68px] text-left disabled:opacity-60">
              <span className="h-10 w-10 flex-shrink-0 rounded-full flex items-center justify-center" style={{ background: CORES.aguaTint, color: CORES.agua }}>
                {salvando === r.ml ? <Loader2 className="h-5 w-5 animate-spin" /> : <I className="h-5 w-5" strokeWidth={1.75} />}
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-foreground tabular-nums leading-tight">{r.ml} ml</span>
                <span className="block text-[13px] text-muted-foreground leading-tight truncate">{r.nome}</span>
              </span>
            </button>
          )
        })}
        <button type="button" onClick={() => setSheetCustom(true)} disabled={salvando !== null}
          className="press app-card min-w-0 flex items-center gap-3 px-3 h-[68px] text-left disabled:opacity-60">
          <span className="h-10 w-10 flex-shrink-0 rounded-full flex items-center justify-center bg-muted text-foreground">
            <Plus className="h-5 w-5" strokeWidth={1.75} />
          </span>
          <span className="min-w-0">
            <span className="block font-medium text-foreground leading-tight">Outro</span>
            <span className="block text-[13px] text-muted-foreground leading-tight truncate">Personalizar</span>
          </span>
        </button>
      </div>

      {/* Últimos 7 dias */}
      <SectionTitle>Últimos 7 dias</SectionTitle>
      <div className="app-card p-4">
        <div className="flex items-end gap-2 h-28" role="group" aria-label="Água por dia">
          {dias.map(k => {
            const total = totalDia(k)
            const bateu = total >= meta.ml
            const sel = k === selected
            const dow = (parseKey(k).getDay() + 6) % 7
            return (
              <button key={k} type="button" onClick={() => setSelected(k)} aria-pressed={sel}
                aria-label={`${format(parseKey(k), "EEEE, d 'de' MMMM", { locale: ptBR })}: ${fmtMl(total)} ml${bateu ? ', meta atingida' : ''}`}
                className="flex-1 h-full flex flex-col items-center justify-end gap-1.5 group">
                <span className="w-full flex-1 flex items-end rounded-lg bg-muted/60 overflow-hidden">
                  <span className="w-full rounded-lg transition-[height] duration-500"
                    style={{ height: `${maxBarra ? Math.max(total ? 6 : 0, (total / maxBarra) * 100) : 0}%`, background: CORES.agua, opacity: bateu ? 1 : 0.55 }} />
                </span>
                <span className={cn('text-xs font-medium', sel ? 'text-foreground' : 'text-muted-foreground')}>
                  {k === todayKey ? 'Hoje' : DIAS_CURTOS[dow]}
                </span>
                <span className={cn('h-1 w-4 rounded-full', sel ? 'bg-foreground' : 'bg-transparent')} />
              </button>
            )
          })}
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          Barras cheias bateram a meta · {dias.filter(k => totalDia(k) >= meta.ml).length} de 7 dias
        </p>
      </div>

      {/* Registros do dia selecionado */}
      <SectionTitle>{tituloLista}</SectionTitle>
      {carregando ? (
        <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : doDia.length === 0 ? (
        <div className="app-card p-4 text-muted-foreground">
          {selected === todayKey ? 'Nada registrado ainda hoje. Toque em um copo acima.' : 'Nenhum registro neste dia.'}
        </div>
      ) : (
        <ul className="space-y-2">
          {doDia.map(r => {
            const I = iconeDo(r.recipiente)
            return (
              <li key={r.id} className="app-card min-w-0 flex items-center gap-3 p-3">
                <IconChip icon={I} color={CORES.agua} tint={CORES.aguaTint} size={44} />
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground tabular-nums">{fmtMl(r.ml)} ml</p>
                  <p className="text-[13px] text-muted-foreground truncate">
                    {r.recipiente ?? 'Água'} · {selected === todayKey ? haQuanto(r.created_at, agora) : format(new Date(r.created_at), 'HH:mm')}
                  </p>
                </div>
                <button type="button" onClick={() => remover(r.id)} disabled={removendo === r.id}
                  aria-label={`Remover ${fmtMl(r.ml)} ml`}
                  className="press h-11 w-11 rounded-full flex items-center justify-center text-muted-foreground hover:text-destructive hover:bg-destructive/10 disabled:opacity-50">
                  {removendo === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-[18px] w-[18px]" strokeWidth={1.75} />}
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <SheetPersonalizar open={sheetCustom} onClose={() => setSheetCustom(false)}
        onAdicionar={async ml => { await adicionar(ml, 'Personalizado'); setSheetCustom(false) }} />
      <SheetMeta open={sheetMeta} onClose={() => setSheetMeta(false)} userId={userId}
        metaProfissionalMl={meta.origem === 'profissional' ? meta.ml : null}
        metaPropria={metaPropria} pesoKg={pesoKg}
        onSalvo={ml => { setMetaPropria(ml); setSheetMeta(false) }} />
    </AppScreen>
  )
}

/** Anel de progresso (SVG). Passa de 100% sem quebrar: o anel só fecha. */
function Anel({ pct, carregando, children }: { pct: number; carregando: boolean; children: React.ReactNode }) {
  const tam = 208, traco = 14, r = (tam - traco) / 2, circ = 2 * Math.PI * r
  const prog = carregando ? 0 : Math.min(100, Math.max(0, pct))
  return (
    <div className="relative" style={{ width: tam, height: tam }} role="img" aria-label={`${pct}% da meta de água`}>
      <svg width={tam} height={tam} className="-rotate-90" aria-hidden="true">
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.14} strokeWidth={traco} />
        <circle cx={tam / 2} cy={tam / 2} r={r} fill="none" stroke={CORES.agua} strokeWidth={traco} strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={circ * (1 - prog / 100)}
          className="transition-[stroke-dashoffset] duration-700 motion-reduce:transition-none" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {carregando ? <Loader2 className="h-6 w-6 animate-spin opacity-70" /> : children}
      </div>
    </div>
  )
}

function SheetPersonalizar({ open, onClose, onAdicionar }: { open: boolean; onClose: () => void; onAdicionar: (ml: number) => Promise<void> }) {
  const [valor, setValor] = useState('')
  const [enviando, setEnviando] = useState(false)
  useEffect(() => { if (open) setValor('') }, [open])
  const ml = Math.round(Number(valor.replace(',', '.')))
  const valido = Number.isFinite(ml) && ml > 0 && ml <= 5000

  async function enviar() {
    if (!valido) return
    setEnviando(true)
    await onAdicionar(ml)
    setEnviando(false)
  }

  return (
    <Sheet open={open} onClose={onClose} title="Adicionar outra quantidade"
      footer={
        <button onClick={enviar} disabled={!valido || enviando} className="btn-primary w-full h-12">
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          {valido ? `Adicionar ${fmtMl(ml)} ml` : 'Adicionar'}
        </button>
      }>
      <Field label="Quantidade (ml)">
        <input className="input-base" inputMode="numeric" autoFocus value={valor}
          onChange={e => setValor(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Ex: 350"
          onKeyDown={e => { if (e.key === 'Enter') enviar() }} />
      </Field>
      <div className="flex flex-wrap gap-2 mt-3">
        {[100, 150, 250, 350, 750, 1000].map(v => (
          <button key={v} type="button" onClick={() => setValor(String(v))}
            className={cn('press h-11 px-4 rounded-full border text-sm font-medium',
              ml === v ? 'bg-foreground text-background border-foreground' : 'border-border text-foreground hover:bg-muted')}>
            {fmtMl(v)} ml
          </button>
        ))}
      </div>
      {valor && !valido && <p className="form-error">Use um valor entre 1 e 5.000 ml.</p>}
    </Sheet>
  )
}

function SheetMeta({ open, onClose, userId, metaProfissionalMl, metaPropria, pesoKg, onSalvo }: {
  open: boolean; onClose: () => void; userId: string
  metaProfissionalMl: number | null; metaPropria: number | null; pesoKg: number | null
  onSalvo: (ml: number | null) => void
}) {
  const [valor, setValor] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  useEffect(() => { if (open) { setValor(metaPropria ? String(metaPropria) : ''); setErro(null) } }, [open, metaPropria])
  const sugestao = sugestaoPorPeso(pesoKg)
  const ml = Math.round(Number(valor))
  const valido = Number.isFinite(ml) && ml >= 500 && ml <= 10000

  async function salvar(novo: number | null) {
    setSalvando(true)
    setErro(null)
    const { error } = await createClient().from('agua_config')
      .upsert({ user_id: userId, meta_ml: novo, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    setSalvando(false)
    if (error) { setErro('Não foi possível salvar a meta. Confira a conexão e tente de novo.'); return }
    onSalvo(novo)
  }

  if (metaProfissionalMl) {
    return (
      <Sheet open={open} onClose={onClose} title="Meta de água">
        <p className="text-[28px] leading-tight tracking-[-0.03em] text-foreground">{fmtL(metaProfissionalMl)} L por dia</p>
        <p className="text-muted-foreground mt-2">
          Essa meta foi definida pelo seu profissional no plano de dieta. Para mudar, converse com ele.
        </p>
      </Sheet>
    )
  }

  return (
    <Sheet open={open} onClose={onClose} title="Meta de água"
      footer={
        <button onClick={() => salvar(ml)} disabled={!valido || salvando} className="btn-primary w-full h-12">
          {salvando && <Loader2 className="h-4 w-4 animate-spin" />} Salvar meta
        </button>
      }>
      <Field label="Meta diária (ml)">
        <input className="input-base" inputMode="numeric" value={valor}
          onChange={e => setValor(e.target.value.replace(/[^0-9]/g, ''))} placeholder="Ex: 2500" />
      </Field>
      {valor && !valido && <p className="form-error">Use um valor entre 500 e 10.000 ml.</p>}
      {sugestao && (
        <button type="button" onClick={() => setValor(String(sugestao))}
          className="press mt-3 w-full text-left rounded-xl border border-border p-3 hover:bg-muted">
          <span className="block text-sm font-medium text-foreground">Usar sugestão: {fmtMl(sugestao)} ml</span>
          <span className="block text-[13px] text-muted-foreground">35 ml por kg, a partir do peso da sua última avaliação ({String(pesoKg).replace('.', ',')} kg)</span>
        </button>
      )}
      <p className="text-sm text-muted-foreground mt-4">
        Se o seu profissional definir água no plano de dieta, a meta dele passa a valer no lugar desta.
      </p>
      {erro && <p role="alert" className="form-error">{erro}</p>}
    </Sheet>
  )
}
